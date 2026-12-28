"""Build feed items in one shape, whatever the source."""
from __future__ import annotations

from .classify import classify, kind_of, organisation, relevance
from .text import clean, item_id

CONFIDENCE = {"official": "confirmed", "registry": "detected", "press": "reported", "community": "discussion"}


def make(source: dict, *, title: str, url: str, published: str, body: str = "", first_seen: str, kind: str | None = None,
         org: str | None = None, anchor: str = "", extra: dict | None = None) -> dict:
    title = clean(title, 220)
    summary = clean(body, 700)
    topics, scores = relevance(title, summary)
    tier = source.get("tier", "official")
    kind = kind or kind_of(title, topics)
    label, reason = classify(kind, tier, title, scores)
    if org is None:
        org = source["org"] if tier == "official" else organisation(title) or organisation(summary[:200], source.get("org", ""))
    item = {
        "id": item_id(url, anchor), "headline": title, "org": org, "published": published, "url": url,
        "source": source["name"], "source_id": source["id"], "tier": tier, "confidence": CONFIDENCE[tier],
        "kind": kind, "topics": topics, "relevance": scores, "class": label, "class_reason": reason,
        "what": summary, "analysis_by": "rules", "first_seen": first_seen, "also": [],
    }
    if anchor:
        item["anchor"] = anchor
    return item | (extra or {})


def top_score(item: dict) -> int:
    return max(r["score"] for r in item["relevance"].values())
