"""arXiv, Hugging Face Daily Papers and Hacker News, all through their public APIs."""
from __future__ import annotations

from datetime import datetime, timedelta

import feedparser

from ..http import FetchError, Http
from ..items import make, top_score
from ..text import canonical_url, clean, iso, parse_iso
from .feeds import entry_time


def parse_arxiv(source: dict, raw: bytes, now: datetime) -> list[dict]:
    feed = feedparser.parse(raw)
    if feed.bozo and not feed.entries:
        raise FetchError("arXiv did not return a readable result")
    papers = []
    for entry in feed.entries:
        when = entry_time(entry)
        if not when or when < now - timedelta(days=10):
            continue
        comment = clean(entry.get("arxiv_comment", ""))
        item = make(source | {"org": "arXiv", "tier": "official"}, title=entry.title, url=canonical_url(entry.id),
                    published=iso(when), body=entry.summary, first_seen=iso(now), kind="paper", org="arXiv",
                    extra={"authors": [a.name for a in entry.get("authors", [])], "abstract": clean(entry.summary),
                           "note": comment, "categories": [t.term for t in entry.get("tags", [])]})
        if top_score(item) >= source["min_relevance"]:
            papers.append(item)
    papers.sort(key=lambda p: (-max(p["relevance"][r]["score"] for r in ("agent", "eval", "voice")),
                               -sum(r["score"] for r in p["relevance"].values()), p["id"]))
    return papers[: source["keep"]]


def collect_arxiv(source: dict, http: Http, now: datetime) -> list[dict]:
    query = " OR ".join(f"cat:{c}" for c in source["categories"])
    resp = http.get(source["url"], params={"search_query": query, "sortBy": "submittedDate",
                                           "sortOrder": "descending", "max_results": source["max_results"]})
    return parse_arxiv(source, resp.content, now)


def parse_hf(source: dict, rows: list[dict], now: datetime) -> list[dict]:
    papers = []
    for row in rows:
        paper = row.get("paper") or {}
        if not paper.get("id") or not paper.get("publishedAt"):
            continue
        item = make(source | {"org": "arXiv", "tier": "official"}, title=paper["title"],
                    url=f"https://arxiv.org/abs/{paper['id']}", published=iso(parse_iso(paper["publishedAt"])),
                    body=paper.get("summary", ""), first_seen=iso(now), kind="paper", org="arXiv",
                    extra={"authors": [a["name"] for a in paper.get("authors", []) if a.get("name")],
                           "abstract": clean(paper.get("summary", "")), "upvotes": paper.get("upvotes"),
                           "code": paper.get("githubRepo")})
        if top_score(item) >= source["min_relevance"]:
            papers.append(item)
    return papers


def collect_hf(source: dict, http: Http, now: datetime) -> list[dict]:
    return parse_hf(source, http.get(source["url"], params={"limit": 100}).json(), now)


def parse_hn(source: dict, hits: list[dict], now: datetime) -> list[dict]:
    items = []
    for hit in hits:
        if not hit.get("title") or hit.get("points", 0) < source["min_points"]:
            continue
        thread = f"https://news.ycombinator.com/item?id={hit['objectID']}"
        item = make(source | {"tier": "community", "org": "Hacker News"}, title=hit["title"], url=thread,
                    published=iso(parse_iso(hit["created_at"])), first_seen=iso(now),
                    body=f"{hit['points']} points and {hit.get('num_comments') or 0} comments on Hacker News.",
                    extra={"also": [{"name": "Linked page", "url": hit["url"]}] if hit.get("url") else []})
        if top_score(item) >= source["min_relevance"]:
            items.append(item)
    return items


def collect_hn(source: dict, http: Http, now: datetime) -> list[dict]:
    since = int((now - timedelta(days=7)).timestamp())
    seen: dict[str, dict] = {}
    for query in source["queries"]:
        params = {"query": query, "tags": "story", "hitsPerPage": 50,
                  "numericFilters": f"created_at_i>{since},points>={source['min_points']}"}
        for hit in http.get(source["url"], params=params).json().get("hits", []):
            seen[hit["objectID"]] = hit
    return parse_hn(source, list(seen.values()), now)
