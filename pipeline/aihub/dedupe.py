"""Merge the same story from several sources, keeping the most authoritative one on top."""
from __future__ import annotations

import re

from .text import canonical_url, parse_iso

TIER_RANK = {"official": 0, "registry": 1, "press": 2, "community": 3}
STOP = {"a", "an", "the", "of", "for", "to", "in", "on", "and", "with", "is", "are", "its", "new", "how", "from",
        "introducing", "announcing", "launches", "releases", "launch", "release", "now", "available"}


def tokens(title: str) -> frozenset[str]:
    return frozenset(w for w in re.findall(r"[a-z0-9][a-z0-9.\-]*[a-z0-9]|[a-z0-9]", title.lower()) if w not in STOP)


def versions(words: frozenset[str]) -> frozenset[str]:
    return frozenset(w for w in words if any(c.isdigit() for c in w))


def similar(a: frozenset[str], b: frozenset[str]) -> bool:
    if len(a) < 3 or len(b) < 3:
        return a == b and bool(a)
    if versions(a) != versions(b):  # "GPT-6.2" and "GPT-6.3" stories are never the same story
        return False
    return len(a & b) / len(a | b) >= 0.7


def _rank(item: dict) -> tuple:
    # Editorial write-ups win, then the stronger tier, then whoever published first.
    return (item.get("analysis_by") != "editorial", TIER_RANK.get(item["tier"], 9), item["published"])


def _merge(keep: dict, drop: dict) -> dict:
    refs = {canonical_url(r["url"]): r for r in keep.get("also", [])}
    for ref in [{"name": drop["source"], "url": drop["url"]}, *drop.get("also", [])]:
        refs.setdefault(canonical_url(ref["url"]), ref)
    refs.pop(canonical_url(keep["url"]), None)
    keep["also"] = sorted(refs.values(), key=lambda r: r["url"])
    keep["first_seen"] = min(keep["first_seen"], drop["first_seen"])
    return keep


def _covered_by(item: dict, covering: list[dict]) -> dict | None:
    """An editorial write-up lists the names it covers, so routine reports of the same launch fold into it."""
    if item["kind"] == "paper" or item.get("covers"):
        return None
    title = item["headline"].lower()
    for lead in covering:
        days = abs((parse_iso(item["published"]) - parse_iso(lead["published"])).days)
        # The press keeps writing about a launch for longer than the vendor does.
        limit = 3 if item["tier"] == "official" else 7
        if days <= limit and any(re.search(rf"(?<![\w.]){re.escape(name)}(?![\w.]*\d)", title) for name in lead["covers"]):
            return lead
    return None


def dedupe(items: list[dict]) -> list[dict]:
    result: list[dict] = []
    by_key: dict[str, dict] = {}
    index: list[tuple[frozenset, dict]] = []
    covering = [i for i in items if i.get("covers")]
    for item in sorted(items, key=_rank):
        key = canonical_url(item["url"]) + ("#" + item["anchor"] if item.get("anchor") else "")
        if key in by_key:
            _merge(by_key[key], item)
            continue
        words = tokens(item["headline"])
        match = _covered_by(item, covering)
        # Papers are identified by URL alone: titles in one subfield look alike.
        if match is None and item["kind"] not in {"paper", "release"}:
            for other_words, other in index:
                days = abs((parse_iso(item["published"]) - parse_iso(other["published"])).days)
                if days <= 4 and similar(words, other_words) and other["source_id"] != item["source_id"]:
                    match = other
                    break
        if match is not None:
            by_key[key] = _merge(match, item)
            continue
        by_key[key] = item
        index.append((words, item))
        result.append(item)
    return sorted(result, key=lambda i: (i["published"], i["id"]), reverse=True)
