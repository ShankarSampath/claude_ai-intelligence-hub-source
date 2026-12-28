"""JSON files are the database: git gives history, diffs and rollback for free."""
from __future__ import annotations

import json
import os
import tempfile
from datetime import datetime, timedelta
from pathlib import Path

from .text import iso, parse_iso

ROOT = Path(os.environ.get("AIHUB_ROOT", Path(__file__).resolve().parents[2]))


def data_dir() -> Path:
    return ROOT / "public/data"


def state_dir() -> Path:
    return ROOT / "data/state"


def load(path: Path, default):
    return json.loads(path.read_text()) if path.exists() else default


def save(path: Path, value) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=path.parent, suffix=".tmp")
    with os.fdopen(fd, "w") as fh:
        json.dump(value, fh, ensure_ascii=False, indent=1, sort_keys=True)
        fh.write("\n")
    os.chmod(tmp, 0o644)
    os.replace(tmp, path)


def content(name: str):
    return json.loads((ROOT / "content" / f"{name}.json").read_text())


def split_archive(items: list[dict], now: datetime, keep_days: int = 60) -> tuple[list[dict], dict[str, list]]:
    """Keep recent items in the main file; move older ones into one file per month."""
    cutoff = iso(now - timedelta(days=keep_days))
    recent, old = [], {}
    for item in items:
        if item["published"] >= cutoff:
            recent.append(item)
        else:
            old.setdefault(item["published"][:7], []).append(item)
    return recent, old


class Status:
    """Per-source health. A failed run never erases the last successful time."""

    def __init__(self, previous: dict, now: datetime):
        self.sources = dict(previous.get("sources", {}))
        self.now = iso(now)

    def record(self, source: dict, ok: bool, count: int = 0, error: str | None = None, note: str | None = None):
        old = self.sources.get(source["id"], {})
        self.sources[source["id"]] = {
            "id": source["id"], "name": source["name"], "tier": source.get("tier", "data"),
            "url": source.get("public_url", source.get("url", "")), "schedule": source.get("schedule", "daily"),
            "sections": source.get("sections", []), "ok": ok, "last_attempt": self.now,
            "last_success": self.now if ok else old.get("last_success"),
            "count": count if ok else old.get("count", 0), "error": error, "note": note,
            "failures": 0 if ok else old.get("failures", 0) + 1,
        }

    def export(self) -> dict:
        sections: dict[str, str | None] = {}
        for src in self.sources.values():
            for section in src["sections"]:
                times = [t for t in (sections.get(section), src["last_success"]) if t]
                sections[section] = max(times, key=parse_iso) if times else None
        return {"generated_at": self.now, "sections": sections, "sources": self.sources}
