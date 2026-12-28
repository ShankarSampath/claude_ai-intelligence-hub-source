"""Command line entry point: `aihub collect`, `aihub weekly`, `aihub validate`."""
from __future__ import annotations

import argparse
import os
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

import yaml

from . import enrich as llm
from . import validate, weekly
from .classify import taxonomy
from .collectors import benchmarks, feeds, models, papers, repos
from .dedupe import dedupe
from .http import FetchError, Http, NotModified
from .items import top_score
from .store import ROOT, Status, content, data_dir, load, save, split_archive, state_dir
from .text import iso
from .text import now as utcnow

LLM_SOURCE = {"id": "llm-analysis", "name": "Claude analysis (optional)", "tier": "data", "schedule": "daily",
              "url": "https://platform.claude.com/docs/en/api/overview", "sections": []}


def attempt(action) -> tuple:
    """Run one source without touching shared state, so sources can run at the same time."""
    try:
        return "ok", *action()
    except NotModified:
        return "unchanged", None, []
    except FetchError as exc:
        return "failed", None, [str(exc)]
    except Exception as exc:  # a parser bug in one source must not stop the others
        return "failed", None, [f"Could not process the response ({type(exc).__name__})"]


def record(status: Status, source: dict, outcome: tuple):
    """Store the outcome. A failure is shown to the reader and existing data stays as it was."""
    state, result, problems = outcome
    if state == "unchanged":
        old = status.sources.get(source["id"], {})
        status.record(source, True, old.get("count", 0), note="Unchanged since the last run")
    elif state == "failed":
        status.record(source, False, error=problems[0])
    else:
        note = f"{len(problems)} skipped: {'; '.join(problems[:2])}" if problems else None
        status.record(source, True, len(result), note=note)
    print(f"  {state:<9} {source['id']}: {problems[0] if state == 'failed' else len(result or [])}")
    return result


def collect(tier: str) -> int:
    now = utcnow()
    config = yaml.safe_load((ROOT / "config/sources.yaml").read_text())
    data, state = data_dir(), state_dir()
    status = Status(load(data / "status.json", {}), now)
    etags = load(state / "etags.json", {})
    http = Http(etags)

    def due(source: dict) -> bool:
        return tier == "daily" or source["schedule"] == "frequent"

    registry_src, swe, packages, github = (config[k] for k in ("model_registry", "swebench", "packages", "github"))
    stars = load(state / "stars.json", {})
    releases: list[dict] = []

    def github_action():
        records, found, problems = repos.collect_github(github, http, content("repos"), stars, now)
        releases.extend(found)
        return records, problems

    news = [(s, lambda s=s: (feeds.collect_feed(s, http, now), [])) for s in config["feeds"]]
    news += [(s, lambda s=s: (feeds.collect_changelog(s, http, now), [])) for s in config["markdown_changelogs"]]
    news += [(config[key], lambda s=config[key], a=action: (a(s, http, now), [])) for key, action in
             (("arxiv", papers.collect_arxiv), ("hf_papers", papers.collect_hf), ("hackernews", papers.collect_hn))]
    data_jobs = [
        (registry_src, lambda: (models.parse_registry(http.get(registry_src["url"], conditional=True).json(), iso(now)[:10]), [])),
        (swe, lambda: (benchmarks.parse_swebench(http.get(swe["url"], conditional=True).json()), [])),
        (packages, lambda: repos.collect_packages(packages, http, load(data / "versions.json", {}))),
        (github, github_action),
    ]
    jobs = [(s, a) for s, a in news + data_jobs if due(s)]
    configured = {s["id"] for s, _ in news + data_jobs}
    with ThreadPoolExecutor(max_workers=8) as pool:
        outcomes = list(pool.map(lambda job: attempt(job[1]), jobs))
    results = {source["id"]: record(status, source, outcome) for (source, _), outcome in zip(jobs, outcomes, strict=True)}

    fresh = [item for source, _ in news for item in results.get(source["id"]) or []]
    seen = load(state / "models_seen.json", {})
    registry = load(state / "registry.json", {})
    if results.get(registry_src["id"]):
        registry = results[registry_src["id"]]
        fresh += models.new_model_items(registry_src, registry, seen, now)
        save(state / "registry.json", registry)
        save(state / "models_seen.json", seen)
    save(data / "models.json", models.join(registry, content("models"), seen))
    if results.get(swe["id"]):
        save(data / "swebench.json", results[swe["id"]])
    if results.get(packages["id"]):
        save(data / "versions.json", results[packages["id"]])
    if results.get(github["id"]):
        fresh += releases
        save(data / "repos.json", results[github["id"]])
        save(state / "stars.json", stars)

    # Stored rule-based items are replaced by the fresh copy; analysed ones are kept.
    stored = load(data / "items.json", [])
    analysed = {i["id"]: i for i in stored if i["analysis_by"].startswith("llm:") or i.get("enrich_failed")}
    first = {i["id"]: i["first_seen"] for i in stored}
    fresh = [analysed.get(i["id"], i | {"first_seen": first.get(i["id"], i["first_seen"])}) for i in fresh]
    fresh_ids = {i["id"] for i in fresh}
    editorial = content("briefings")
    kept = [i for i in stored if i["id"] not in fresh_ids and i["analysis_by"] != "editorial"]
    items = dedupe([dict(i, also=list(i.get("also", []))) for i in editorial] + fresh + kept)
    items = [i for i in items if i["tier"] in ("official", "registry") or top_score(i) >= 4]

    if tier == "daily":
        configured.add(LLM_SOURCE["id"])
        if llm.enabled():
            def llm_action():
                done, problems = llm.enrich(items)
                return [None] * done, problems

            record(status, LLM_SOURCE, attempt(llm_action))
        else:
            status.sources[LLM_SOURCE["id"]] = LLM_SOURCE | {
                "ok": None, "last_attempt": None, "last_success": None, "count": 0, "error": None, "failures": 0,
                "note": "Not configured. Add the ANTHROPIC_API_KEY secret to turn it on."}

    recent, old = split_archive(items, now)
    for month, rows in old.items():
        path = data / "archive" / f"{month}.json"
        save(path, dedupe(rows + load(path, [])))
    errors = validate.check_items(recent)
    if errors:
        print("\n".join(errors), file=sys.stderr)
        return 1
    status.sources = {k: v for k, v in status.sources.items() if k in configured}
    save(data / "items.json", recent)
    months = sorted((p.stem for p in (data / "archive").glob("*.json")), reverse=True)
    save(data / "status.json", status.export() | {
        "archive": months, "topics": {t["id"]: t["label"] for t in taxonomy()["topics"]}})
    save(state / "etags.json", etags)
    failed = [s for s in status.sources.values() if s["ok"] is False]
    print(f"{len(recent)} items, {len(failed)} of {len(status.sources)} sources failing")
    if summary := os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(summary, "a") as fh:
            fh.write(f"### Collection ({tier})\n{len(recent)} items stored\n\n| Source | Result |\n|---|---|\n")
            for s in status.sources.values():
                state_text = "not configured" if s["ok"] is None else "ok" if s["ok"] else f"failed: {s['error']}"
                fh.write(f"| {s['name']} | {state_text} |\n")
    # Only a total outage fails the job: single failures are shown on the status page instead.
    ran = [s for s in status.sources.values() if s["last_attempt"] == status.now]
    return 1 if ran and all(s["ok"] is False for s in ran) else 0


def run_weekly() -> int:
    now = utcnow()
    items = load(data_dir() / "items.json", [])
    index_path = data_dir() / "weekly/index.json"
    index = set(load(index_path, []))
    for day in ((now - timedelta(days=7)).date(), now.date()):
        summary = weekly.summarise(items, day, now)
        if summary["total"]:
            save(data_dir() / "weekly" / f"{summary['id']}.json", summary)
            index.add(summary["id"])
    save(index_path, sorted(index, reverse=True))
    print("weekly summaries:", ", ".join(sorted(index)))
    return 0


def run_validate() -> int:
    errors = validate.check_all()
    print("\n".join(errors) if errors else "content and data are valid")
    return 1 if errors else 0


def main() -> int:
    parser = argparse.ArgumentParser(prog="aihub")
    sub = parser.add_subparsers(dest="command", required=True)
    p = sub.add_parser("collect", help="fetch sources and update public/data")
    p.add_argument("--tier", choices=["frequent", "daily"], default="daily")
    sub.add_parser("weekly", help="write the weekly summaries")
    sub.add_parser("validate", help="check curated content and collected data")
    args = parser.parse_args()
    return {"collect": lambda: collect(args.tier), "weekly": run_weekly, "validate": run_validate}[args.command]()


if __name__ == "__main__":
    sys.exit(main())
