"""GitHub repositories, releases and star history; package versions from PyPI and npm."""
from __future__ import annotations

import re
from datetime import datetime, timedelta
from urllib.parse import quote

from ..http import FetchError, Http
from ..items import make
from ..text import clean, iso, parse_iso

SEMVER = re.compile(r"^v?(\d+)\.(\d+)(?:\.(\d+))?$")


def repo_record(raw: dict, topic: str) -> dict:
    licence = (raw.get("license") or {}).get("spdx_id")
    return {
        "repo": raw["full_name"], "url": raw["html_url"], "description": clean(raw.get("description"), 240),
        "owner": raw["owner"]["login"], "stars": raw["stargazers_count"], "forks": raw.get("forks_count"),
        "language": raw.get("language"), "license": licence if licence != "NOASSERTION" else "See repository",
        "updated": raw.get("pushed_at"), "created": raw.get("created_at"), "archived": raw.get("archived", False),
        "topic": topic,
    }


def star_growth(history: dict[str, int], stars: int, now: datetime, days: int = 7) -> dict | None:
    """Growth since the snapshot nearest to `days` ago. None until there is one at least a day old."""
    target = now - timedelta(days=days)
    past = [(abs((parse_iso(d) - target).total_seconds()), d) for d in history
            if (now - parse_iso(d)) >= timedelta(hours=20)]
    if not past:
        return None
    _, day = min(past)
    return {"stars": stars - history[day], "days": max(1, round((now - parse_iso(day)).total_seconds() / 86400))}


def release_items(source: dict, repo: str, rows: list[dict], org: str, now: datetime) -> list[dict]:
    items = []
    for row in rows:
        if row.get("draft") or row.get("prerelease") or not row.get("published_at"):
            continue
        when = parse_iso(row["published_at"])
        version = re.search(r"(\d+)\.(\d+)(?:\.(\d+))?$", row["tag_name"])
        # Patch releases go to the version table, not the news feed.
        if when < now - timedelta(days=21) or not version or version.group(3) not in (None, "0"):
            continue
        items.append(make(source | {"tier": "official", "org": org}, title=f"{repo.split('/')[1]} {row['tag_name']} released",
                          url=row["html_url"], published=iso(when), body=re.sub(r"[#*`]+", "", row.get("body") or ""),
                          first_seen=iso(now), kind="release", org=org))
    return items


def collect_github(source: dict, http: Http, watch: list[dict], stars: dict, now: datetime) -> tuple[list[dict], list[dict], list[str]]:
    today = iso(now)[:10]
    records: dict[str, dict] = {}
    releases, problems = [], []
    for entry in watch:
        name = entry["repo"]
        try:
            raw = http.get(f"https://api.github.com/repos/{name}").json()
            records[name] = repo_record(raw, entry["topic"]) | {"watch": True, "key": name}
            if entry.get("releases", True):
                rows = http.get(f"https://api.github.com/repos/{name}/releases", params={"per_page": 5}).json()
                releases += release_items(source, name, rows, entry.get("org", raw["owner"]["login"]), now)
        except FetchError as exc:
            if "Rate limit" in str(exc):
                raise
            problems.append(f"{name}: {exc}")
    since = (now - timedelta(days=source["created_within_days"])).date().isoformat()
    for search in source["search"]:
        query = f"{search['q']} created:>{since} stars:>={source['min_stars']} archived:false"
        try:
            found = http.get("https://api.github.com/search/repositories",
                             params={"q": query, "sort": "stars", "order": "desc", "per_page": source["per_query"]}).json()
        except FetchError as exc:
            problems.append(f"search {search['topic']}: {exc}")
            continue
        for raw in found.get("items", []):
            records.setdefault(raw["full_name"], repo_record(raw, search["topic"]) | {"watch": False, "key": raw["full_name"]})
    if not records:
        raise FetchError("; ".join(problems[:3]) or "GitHub returned no repositories")
    for name, rec in records.items():
        history = stars.setdefault(name, {})
        rec["growth"] = star_growth(history, rec["stars"], now)
        history[today] = rec["stars"]
        for day in sorted(history)[:-40]:
            del history[day]
    for name in [n for n in stars if n not in records]:
        if (now - parse_iso(max(stars[name]))).days > 60:
            del stars[name]
    return list(records.values()), releases, problems


def pypi_version(raw: dict) -> dict:
    version = raw["info"]["version"]
    times = [u["upload_time_iso_8601"] for u in raw.get("urls", [])]
    return {"version": version, "released": iso(parse_iso(min(times))) if times else None,
            "url": f"https://pypi.org/project/{raw['info']['name']}/{version}/"}


def npm_version(name: str, raw: dict) -> dict:
    version = raw["dist-tags"]["latest"]
    return {"version": version, "released": iso(parse_iso(raw["time"][version])),
            "url": f"https://www.npmjs.com/package/{name}/v/{version}"}


def collect_packages(source: dict, http: Http, previous: dict) -> tuple[dict, list[str]]:
    out, problems = dict(previous), []
    for name in source["pypi"]:
        try:
            out[name] = pypi_version(http.get(f"https://pypi.org/pypi/{quote(name)}/json").json())
        except (FetchError, KeyError) as exc:
            problems.append(f"{name}: {exc}")
    for name in source["npm"]:
        try:
            out[name] = npm_version(name, http.get(f"https://registry.npmjs.org/{quote(name, safe='@')}").json())
        except (FetchError, KeyError) as exc:
            problems.append(f"{name}: {exc}")
    if len(problems) == len(source["pypi"]) + len(source["npm"]):
        raise FetchError(problems[0])
    return out, problems
