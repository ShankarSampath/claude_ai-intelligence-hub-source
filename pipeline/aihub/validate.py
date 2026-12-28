"""Checks that run in CI and before every data commit. Nothing without a source and a date gets published."""
from __future__ import annotations

from .classify import CLASSES, ROLES
from .store import content, data_dir, load
from .text import parse_iso

ITEM_FIELDS = ("id", "headline", "org", "published", "url", "source", "tier", "kind", "relevance", "class", "class_reason", "what")
AGENT_FIELDS = ("id", "name", "developer", "status", "what", "problem", "architecture", "workflow", "different", "models",
                "integrations", "strengths", "weaknesses", "use_cases", "repo", "docs", "project", "matrix", "checked")
TOOL_FIELDS = ("id", "name", "maker", "status", "evaluates", "how", "metrics", "architecture", "integration", "strengths",
               "limitations", "alternatives", "exercise", "docs", "matrix", "checked")
PROJECT_FIELDS = ("id", "title", "objective", "difficulty", "hours", "tech", "architecture", "steps", "references",
                  "output", "criteria", "tags")
SCORE_FIELDS = ("benchmark", "version", "group", "model", "score", "unit", "reporter", "source", "date", "conditions", "dimension")


def _missing(rows: list[dict], fields: tuple, label: str) -> list[str]:
    return [f"{label} {r.get('id') or r.get('model') or '?'}: missing {f}" for r in rows for f in fields
            if r.get(f) in (None, "", [], {})]


def check_items(items: list[dict]) -> list[str]:
    errors = _missing([i for i in items], ITEM_FIELDS[:-1], "item")
    ids = [i["id"] for i in items]
    errors += [f"item {i}: duplicate id" for i in {x for x in ids if ids.count(x) > 1}] if len(set(ids)) != len(ids) else []
    for item in items:
        if not str(item.get("url", "")).startswith("https://") and not str(item.get("url", "")).startswith("http://"):
            errors.append(f"item {item['id']}: bad url")
        if item.get("class") not in CLASSES:
            errors.append(f"item {item['id']}: unknown class {item.get('class')}")
        if set(item.get("relevance", {})) != set(ROLES) or any(not r.get("why") for r in item["relevance"].values()):
            errors.append(f"item {item['id']}: each role needs a score and a reason")
        try:
            parse_iso(item["published"])
        except ValueError:
            errors.append(f"item {item['id']}: bad date")
    return errors


def check_content() -> list[str]:
    errors = check_items(content("briefings"))
    errors += _missing(content("briefings"), ("why", "technical", "changed", "implications"), "briefing")
    errors += _missing(content("agents")["items"], AGENT_FIELDS, "agent")
    errors += _missing(content("evaltools")["items"], TOOL_FIELDS, "eval tool")
    errors += _missing(content("projects"), PROJECT_FIELDS, "project")
    errors += _missing(content("models"), ("id", "name", "org", "released", "release_source", "license", "type"), "model")
    bench = content("benchmarks")
    errors += _missing(bench["benchmarks"], ("id", "name", "measures", "method", "limits", "url"), "benchmark")
    errors += _missing(bench["scores"], SCORE_FIELDS, "score")
    known = {b["id"] for b in bench["benchmarks"]}
    groups: dict[str, set] = {}
    for s in bench["scores"]:
        if s["benchmark"] not in known:
            errors.append(f"score {s['model']}: unknown benchmark {s['benchmark']}")
        groups.setdefault(s["group"], set()).add((s["benchmark"], s["version"], s["source"], s["unit"]))
    # One chart = one benchmark version from one publication. This is what stops invalid comparisons.
    errors += [f"score group {g}: mixes benchmark versions or publications" for g, v in groups.items() if len(v) > 1]
    return errors


def check_all() -> list[str]:
    return check_content() + check_items(load(data_dir() / "items.json", []))
