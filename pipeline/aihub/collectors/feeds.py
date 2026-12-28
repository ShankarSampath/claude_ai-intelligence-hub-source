"""RSS/Atom feeds and Markdown changelogs."""
from __future__ import annotations

import re
import time
from calendar import timegm
from datetime import UTC, datetime, timedelta

import feedparser

from ..http import FetchError, Http
from ..items import make, top_score
from ..text import iso, strip_markdown
from ..text import now as utcnow


def entry_time(entry) -> datetime | None:
    for key in ("published_parsed", "updated_parsed"):
        value = entry.get(key)
        if isinstance(value, time.struct_time):
            return datetime.fromtimestamp(timegm(value), UTC)
    return None


def parse_feed(source: dict, raw: bytes, now: datetime, window_days: int = 21) -> list[dict]:
    feed = feedparser.parse(raw)
    if feed.bozo and not feed.entries:
        raise FetchError(f"{source['name']} did not return a readable feed")
    items = []
    for entry in feed.entries:
        when = entry_time(entry)
        link = entry.get("link")
        # No date or no link means the item cannot be verified, so it is skipped rather than guessed.
        if not when or not link or not entry.get("title"):
            continue
        if when < now - timedelta(days=window_days) or when > now + timedelta(days=1):
            continue
        body = entry.get("summary") or (entry.content[0].value if entry.get("content") else "")
        item = make(source, title=entry.title, url=link, published=iso(when), body=body, first_seen=iso(now))
        if top_score(item) >= source.get("min_relevance", 0):
            items.append(item)
    return items


def collect_feed(source: dict, http: Http, now: datetime | None = None) -> list[dict]:
    return parse_feed(source, http.get(source["url"], conditional=True).content, now or utcnow())


DATE_HEADING = re.compile(r"^#{2,4}\s+([A-Z][a-z]+ \d{1,2}, \d{4})\s*$")


def parse_changelog(source: dict, text: str, now: datetime, window_days: int = 30) -> list[dict]:
    items, day = [], None
    for line in text.splitlines():
        heading = DATE_HEADING.match(line)
        if heading:
            day = datetime.strptime(heading.group(1), "%B %d, %Y").replace(tzinfo=UTC)
            continue
        if day is None or not re.match(r"^[*-]\s+\S", line):
            continue
        if day < now - timedelta(days=window_days):
            break
        body = strip_markdown(line[1:])
        first = re.split(r"(?<=[a-z0-9)])[.:]\s+(?=[A-Z])", body, maxsplit=1)[0].rstrip(".")
        anchor = re.sub(r"[^a-z0-9]+", "-", first.lower())[:60]
        item = make(source, title=first, url=source["public_url"], published=iso(day), body=body,
                    first_seen=iso(now), anchor=anchor, extra={"date_only": True})
        if top_score(item) >= source.get("min_relevance", 0):
            items.append(item)
    if day is None:
        raise FetchError(f"{source['name']} no longer has dated headings")
    return items


def collect_changelog(source: dict, http: Http, now: datetime | None = None) -> list[dict]:
    return parse_changelog(source, http.get(source["url"], conditional=True).text, now or utcnow())
