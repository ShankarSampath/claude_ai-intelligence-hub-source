import json

import pytest
from aihub import cli, store, validate, weekly
from aihub.collectors import benchmarks, feeds, models, papers, repos
from aihub.http import FetchError

RSS = b"""<?xml version="1.0"?><rss version="2.0"><channel><title>x</title>
<item><title>New agent evaluation toolkit</title><link>https://lab.example/a</link><pubDate>Sun, 27 Dec 2026 10:00:00 GMT</pubDate>
<description>&lt;p&gt;Trace agents.&lt;/p&gt;</description></item>
<item><title>No date</title><link>https://lab.example/b</link></item>
<item><title>Old agent post</title><link>https://lab.example/c</link><pubDate>Mon, 01 Jun 2026 10:00:00 GMT</pubDate></item>
</channel></rss>"""

ATOM = b"""<feed xmlns="http://www.w3.org/2005/Atom" xmlns:arxiv="http://arxiv.org/schemas/atom">
<entry><id>http://arxiv.org/abs/2612.00001v2</id><title>Benchmarking LLM agents</title><published>2026-12-26T00:00:00Z</published>
<summary>We evaluate agents.</summary><author><name>A. Author</name></author></entry>
<entry><id>http://arxiv.org/abs/2612.00002v1</id><title>Protein folding rates</title><published>2026-12-26T00:00:00Z</published>
<summary>Biology.</summary></entry></feed>"""


def test_feed_skips_undated_and_old_entries(official, now):
    rows = feeds.parse_feed(official, RSS, now)
    assert [r["url"] for r in rows] == ["https://lab.example/a"]
    assert rows[0]["what"] == "Trace agents." and rows[0]["confidence"] == "confirmed"


def test_broken_feed_is_reported(official, now):
    with pytest.raises(FetchError):
        feeds.parse_feed(official, b"<html>blocked", now)


def test_changelog_entries_get_their_own_ids(official, now):
    text = "### December 21, 2026\n- We added tracing for agents. Details here.\n- We changed `max_tokens` for tools.\n### January 1, 2026\n- Old."
    rows = feeds.parse_changelog(official, text, now)
    assert len(rows) == 2 and len({r["id"] for r in rows}) == 2
    assert all(r["date_only"] and r["published"].startswith("2026-12-21") for r in rows)


def test_arxiv_keeps_only_relevant_papers(now):
    source = {"id": "arxiv", "name": "arXiv", "min_relevance": 5, "keep": 10}
    rows = papers.parse_arxiv(source, ATOM, now)
    assert [r["url"] for r in rows] == ["https://arxiv.org/abs/2612.00001"]
    assert rows[0]["authors"] == ["A. Author"] and rows[0]["class"] == "Interesting research"


def test_hf_papers_carry_code_links(now):
    source = {"id": "hf", "name": "HF", "min_relevance": 5}
    row = {"paper": {"id": "2612.1", "publishedAt": "2026-12-26T00:00:00.000Z", "title": "Agent benchmark", "summary": "",
                     "authors": [{"name": "B"}], "githubRepo": "https://github.com/a/b"}}
    assert papers.parse_hf(source, [row, {"paper": {}}], now)[0]["code"] == "https://github.com/a/b"


def test_hacker_news_is_marked_as_discussion(now):
    source = {"id": "hn", "name": "HN", "min_points": 50, "min_relevance": 4}
    hit = {"objectID": "1", "title": "Show HN: agent evals", "points": 90, "num_comments": 3, "created_at": "2026-12-27T00:00:00Z", "url": "https://x.y"}
    rows = papers.parse_hn(source, [hit, hit | {"points": 3}], now)
    assert len(rows) == 1 and rows[0]["confidence"] == "discussion"


def registry(extra=()):
    rows = {f"gpt-{n}": {"litellm_provider": "openai", "mode": "chat", "input_cost_per_token": 1e-6, "output_cost_per_token": 4e-6,
                         "max_input_tokens": 1000, "supports_vision": True} for n in range(30, 52)}
    rows["gpt-30"]["input_cost_per_token"] = 0
    rows["gpt-31"]["deprecation_date"] = "2026-01-01"
    return rows | dict(extra)


def test_registry_prices_and_retired_models():
    out = models.parse_registry(registry(), "2026-12-28")
    assert out["gpt-32"]["price_in"] == 1.0 and out["gpt-32"]["price_out"] == 4.0 and out["gpt-32"]["caps"] == ["vision"]
    assert out["gpt-30"]["price_in"] is None, "zero means unknown, never free"
    assert "gpt-31" not in out


def test_registry_format_change_is_an_error():
    with pytest.raises(FetchError):
        models.parse_registry({"a": {}}, "2026-12-28")


def test_new_models_are_flagged_only_after_the_baseline(now):
    source = {"id": "reg", "name": "Registry", "public_url": "https://r.example"}
    seen: dict = {}
    first = models.parse_registry(registry(), "2026-12-28")
    assert models.new_model_items(source, first, seen, now) == []
    second = models.parse_registry(registry([("gpt-99", registry()["gpt-40"])]), "2026-12-28")
    rows = models.new_model_items(source, second, seen, now)
    assert [r["confidence"] for r in rows] == ["detected"] and "gpt-99" in rows[0]["headline"]
    assert models.new_model_items(source, second, seen, now) == []


def test_join_uses_the_registry_alias():
    rows = models.join({"gemini-x": {"id": "gemini-x", "org": "G", "caps": [], "context": 5, "price_in": 1, "price_out": 2}},
                       [{"id": "gemini-4-x", "registry_id": "gemini-x", "name": "Gemini X", "org": "G"}], {})
    assert len(rows) == 1 and rows[0]["price_in"] == 1 and rows[0]["tracked"] and rows[0]["name"] == "Gemini X"


def test_swebench_history_only_rises():
    row = {"name": "a", "date": "2025-01-01", "resolved": 10, "tags": ["Org: X", "System: Attempts - 1"]}
    raw = {"leaderboards": [{"name": "Verified", "results": [row, row | {"date": "2025-02-01", "resolved": 8}, row | {"date": "2025-03-01", "resolved": 20}]}]}
    board = benchmarks.parse_swebench(raw)["Verified"]
    assert [h["score"] for h in board["history"]] == [10, 20] and board["top"][0]["attempts"] == "1"


def test_star_growth_needs_an_older_snapshot(now):
    assert repos.star_growth({"2026-12-28": 100}, 120, now) is None
    assert repos.star_growth({"2026-12-21": 100, "2026-12-27": 118}, 120, now) == {"stars": 20, "days": 7}


def test_patch_and_pre_releases_stay_out_of_the_news(now):
    base = {"published_at": "2026-12-27T00:00:00Z", "html_url": "https://github.com/a/b/releases/1", "body": "agents"}
    rows = [base | {"tag_name": "v1.2.0"}, base | {"tag_name": "v1.2.1", "html_url": "https://github.com/a/b/2"},
            base | {"tag_name": "v2.0.0", "prerelease": True}]
    assert [r["headline"] for r in repos.release_items({"id": "g", "name": "GitHub"}, "a/b", rows, "A", now)] == ["b v1.2.0 released"]


def test_weekly_summary_counts(official, now):
    rows = feeds.parse_feed(official, RSS, now)
    week = weekly.summarise(rows, rows and now.date().replace(day=27), now)
    assert week["id"] == "2026-W52" and week["total"] == 1 and week["complete"]


# --- whole pipeline, with no network ---

@pytest.fixture
def project(tmp_path, monkeypatch):
    for name in ("content", "config"):
        (tmp_path / name).symlink_to(store.ROOT / name)
    for module in (store, cli):
        monkeypatch.setattr(module, "ROOT", tmp_path)
    monkeypatch.setattr(cli, "content", store.content)
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    return tmp_path


def test_total_outage_fails_the_job_but_keeps_data(project, monkeypatch):
    def down(self, url, **kw):
        raise FetchError("HTTP 503")
    monkeypatch.setattr(cli.Http, "get", down)
    assert cli.collect("daily") == 1
    items = json.loads((project / "public/data/items.json").read_text())
    status = json.loads((project / "public/data/status.json").read_text())
    assert items and all(s["last_success"] is None for s in status["sources"].values())
    assert status["sources"]["llm-analysis"]["ok"] is None


def test_partial_outage_is_a_success_and_second_run_adds_nothing(project, monkeypatch):
    class Reply:
        content = RSS

    def get(self, url, **kw):
        if "openai.com" in url:
            return Reply()
        raise FetchError("HTTP 503")
    monkeypatch.setattr(cli.Http, "get", get)
    monkeypatch.setattr(cli, "utcnow", lambda: __import__("datetime").datetime(2026, 12, 28, 6, tzinfo=__import__("datetime").UTC))
    assert cli.collect("frequent") == 0
    path = project / "public/data/items.json"
    first = path.read_text()
    assert "https://lab.example/a" in first
    assert cli.collect("frequent") == 0 and path.read_text() == first


def test_repository_content_is_valid():
    assert validate.check_content() == []


def test_validation_rejects_mixed_benchmark_versions(monkeypatch):
    real = store.content

    def broken(name):
        value = real(name)
        if name == "benchmarks":
            value["scores"][0] = value["scores"][0] | {"version": "9.9"}
        return value
    monkeypatch.setattr(validate, "content", broken)
    assert any("mixes benchmark versions" in e for e in validate.check_content())
