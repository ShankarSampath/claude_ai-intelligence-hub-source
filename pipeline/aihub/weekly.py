"""Weekly research summary computed from collected items, so every line links to a source."""
from __future__ import annotations

from collections import Counter
from datetime import date, datetime, timedelta

from .classify import taxonomy
from .items import top_score
from .text import iso


def week_bounds(day: date) -> tuple[date, date]:
    monday = day - timedelta(days=day.weekday())
    return monday, monday + timedelta(days=6)


def summarise(items: list[dict], day: date, now: datetime) -> dict:
    start, end = week_bounds(day)

    def between(a: date, b: date) -> list[dict]:
        return [i for i in items if a.isoformat() <= i["published"][:10] <= b.isoformat()]

    this, last = between(start, end), between(start - timedelta(days=7), start - timedelta(days=1))
    labels = {t["id"]: t["label"] for t in taxonomy()["topics"]}
    now_topics = Counter(t for i in this for t in i["topics"])
    old_topics = Counter(t for i in last for t in i["topics"])

    def pick(kinds: set[str], n: int) -> list[dict]:
        rows = [i for i in this if i["kind"] in kinds]
        rows.sort(key=lambda i: (i["analysis_by"] == "rules", -top_score(i), i["published"], i["id"]))
        # Copied in full, so an old summary still reads well after its items move to the archive.
        return [{k: i[k] for k in ("id", "headline", "url", "org", "published", "class", "what")} for i in rows[:n]]

    iso_year, iso_week, _ = start.isocalendar()
    return {
        "id": f"{iso_year}-W{iso_week:02d}", "start": start.isoformat(), "end": end.isoformat(), "generated_at": iso(now),
        "complete": now.date() > end, "counts": dict(Counter(i["kind"] for i in this)), "total": len(this),
        "previous_total": len(last),
        "topics": [{"id": t, "label": labels.get(t, t), "count": c, "previous": old_topics.get(t, 0)}
                   for t, c in now_topics.most_common(10)],
        "highlights": {"models": pick({"model"}, 5), "agents": pick({"agent", "release"}, 5), "evaluation": pick({"eval"}, 5),
                       "papers": pick({"paper"}, 8), "voice": pick({"voice"}, 4), "companies": pick({"company"}, 4)},
    }
