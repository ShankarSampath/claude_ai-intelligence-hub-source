import pytest
import requests
from aihub import enrich
from aihub.classify import classify, relevance
from aihub.dedupe import dedupe
from aihub.http import FetchError, Http, NotModified
from aihub.items import make
from aihub.store import Status, split_archive
from aihub.text import canonical_url, clean, strip_markdown
from conftest import FakeResponse, FakeSession

SEEN = "2026-12-28T00:00:00Z"


def item(source, title, url, day="2026-12-27", **kw):
    return make(source, title=title, url=url, published=f"{day}T10:00:00Z", first_seen=SEEN, **kw)


# --- text ---

@pytest.mark.parametrize("raw,expected", [
    ("https://www.Example.com/a/?utm_source=x&id=2#top", "https://example.com/a?id=2"),
    ("http://arxiv.org/pdf/2612.01234v3.pdf", "https://arxiv.org/abs/2612.01234"),
])
def test_canonical_url(raw, expected):
    assert canonical_url(raw) == expected


def test_clean_removes_scripts_and_markup():
    assert clean("<p>Hi <b>there</b><script>alert(1)</script> &amp; bye</p>") == "Hi there & bye"


def test_markdown_keeps_identifiers():
    assert strip_markdown("The **new** `stop_reason` is [`schema_enforcement_failed`](https://x.y)") == \
        "The new stop_reason is schema_enforcement_failed"


# --- classification ---

def test_relevance_explains_itself():
    topics, scores = relevance("A benchmark for LLM judges", "We test agents.")
    assert {"benchmarks", "judge", "agents"} <= set(topics)
    assert scores["eval"]["score"] > scores["agent"]["score"] > scores["voice"]["score"]
    assert "in the headline" in scores["eval"]["why"]


def test_rules_never_claim_a_breakthrough():
    top = {"agent": {"score": 10}, "eval": {"score": 10}, "voice": {"score": 10}}
    for kind in ("paper", "repo", "model", "agent", "eval", "company"):
        for tier in ("official", "press", "registry", "community"):
            assert classify(kind, tier, "Introducing GPT-9, a historic breakthrough", top)[0] != "Critical breakthrough"


# --- deduplication ---

def test_same_story_keeps_the_official_source(official):
    press = {"id": "press", "name": "News site", "tier": "press"}
    merged = dedupe([
        item(press, "OpenAI launches Agent Builder for enterprise teams", "https://news.example/1", "2026-12-26"),
        item(official, "Introducing Agent Builder for enterprise teams OpenAI", "https://lab.example/builder"),
    ])
    assert len(merged) == 1
    assert merged[0]["url"] == "https://lab.example/builder"
    assert merged[0]["also"] == [{"name": "News site", "url": "https://news.example/1"}]


def test_different_versions_are_different_stories(official):
    other = official | {"id": "other"}
    assert len(dedupe([item(official, "GPT-6.2 for coding agents is here", "https://a.example/1"),
                       item(other, "GPT-6.3 for coding agents is here", "https://b.example/2")])) == 2


def test_dedupe_is_stable_when_run_again(official):
    rows = [item(official, "Agent tracing update", "https://a.example/1?utm_source=x"),
            item(official, "Agent tracing update", "https://a.example/1")]
    once = dedupe(rows)
    assert len(once) == 1 and dedupe(once) == once


def test_editorial_note_absorbs_reports_it_covers(official):
    lead = item(official, "Our summary of the launch", "https://a.example/lead") | {"analysis_by": "editorial", "covers": ["claude opus 5.6"]}
    report = item(official | {"id": "p", "tier": "press"}, "Hands on with Claude Opus 5.6 today", "https://p.example/1")
    later = item(official | {"id": "p", "tier": "press"}, "Hands on with Claude Opus 5.6.1 today", "https://p.example/2")
    assert {i["url"] for i in dedupe([lead, report, later])} == {"https://a.example/lead", "https://p.example/2"}


# --- storage and status ---

def test_failed_run_keeps_last_success(now):
    source = {"id": "a", "name": "A", "sections": ["models"]}
    old = {"sources": {"a": {"last_success": "2026-12-20T00:00:00Z", "count": 7, "failures": 1}}}
    status = Status(old, now)
    status.record(source, False, error="HTTP 500")
    out = status.export()
    assert out["sources"]["a"] | {"ok": False, "last_success": "2026-12-20T00:00:00Z", "count": 7, "failures": 2} == out["sources"]["a"]
    assert out["sections"]["models"] == "2026-12-20T00:00:00Z"


def test_old_items_move_to_a_monthly_archive(official, now):
    recent, old = split_archive([item(official, "new", "https://a.example/1"), item(official, "old", "https://a.example/2", "2026-09-03")], now)
    assert [i["headline"] for i in recent] == ["new"] and list(old) == ["2026-09"]


# --- http ---

def client(replies, etags=None):
    waits = []
    return Http(etags, session=FakeSession(replies), sleep=waits.append, clock=lambda: 0.0), waits


def test_retries_and_honours_retry_after():
    http, waits = client([FakeResponse(429, {"Retry-After": "7"}), FakeResponse(200)])
    assert http.get("https://x.example/feed").ok
    assert 7 in waits


def test_does_not_retry_a_missing_page():
    http, _ = client([FakeResponse(404)])
    with pytest.raises(FetchError, match="404"):
        http.get("https://x.example/feed")
    assert len(http.session.calls) == 1


def test_timeouts_give_up_with_a_clear_message():
    http, _ = client([requests.Timeout()] * 3)
    with pytest.raises(FetchError, match="Timeout contacting x.example after 3 attempts"):
        http.get("https://x.example/feed")


def test_github_rate_limit_stops_at_once():
    http, _ = client([FakeResponse(403, {"X-RateLimit-Remaining": "0"})])
    with pytest.raises(FetchError, match="Rate limit"):
        http.get("https://api.github.com/repos/a/b")


def test_etags_and_token_scope(monkeypatch):
    monkeypatch.setenv("GITHUB_TOKEN", "secret")
    http, _ = client([FakeResponse(200, {"ETag": "abc"}), FakeResponse(304), FakeResponse(200)])
    http.get("https://x.example/feed", conditional=True)
    with pytest.raises(NotModified):
        http.get("https://x.example/feed", conditional=True)
    http.get("https://api.github.com/x")
    sent = [kw["headers"] for _, kw in http.session.calls]
    assert sent[1]["If-None-Match"] == "abc"
    assert "Authorization" not in sent[0] and sent[2]["Authorization"] == "Bearer secret"


# --- optional analysis ---

NOTE = {"why": "It cuts cost by 40%.", "technical": "Not stated in the source.", "changed": "Faster.",
        "implications": "Try it on 50 cases.", "classification": "Important update"}


def rich(source):
    body = "The new agent evaluation tracing feature cuts cost by 40% for teams who run agent benchmarks every day."
    return item(source, "Agent evaluation tracing", "https://a.example/1", body=body)


def test_analysis_accepts_grounded_numbers(official):
    row = rich(official)
    assert enrich.enrich([row], call=lambda _: NOTE, model="m") == (1, [])
    assert row["analysis_by"] == "llm:m" and row["implications"] == "Try it on 50 cases."


def test_analysis_with_invented_numbers_is_rejected(official):
    row = rich(official)
    done, problems = enrich.enrich([row], call=lambda _: NOTE | {"technical": "It scores 97.3."}, model="m")
    assert done == 0 and "97.3" in problems[0]
    assert row["analysis_by"] == "rules" and "technical" not in row


def test_api_failure_leaves_items_alone(official):
    def boom(_):
        raise RuntimeError("overloaded")
    row = rich(official)
    assert enrich.enrich([row], call=boom, model="m")[0] == 0 and row["analysis_by"] == "rules"
