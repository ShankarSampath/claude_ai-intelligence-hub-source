"""SWE-bench: the project publishes its leaderboard as JSON."""
from __future__ import annotations

from ..http import FetchError

BOARDS = {"Verified", "Multilingual", "Multimodal", "Lite"}


def _tag(tags: list[str], prefix: str) -> list[str]:
    return [t.split(":", 1)[1].strip() for t in tags or [] if t.startswith(prefix + ":")]


def parse_swebench(raw: dict) -> dict:
    boards = {}
    for board in raw.get("leaderboards", []):
        if board["name"] not in BOARDS:
            continue
        rows = []
        for r in board["results"]:
            if r.get("resolved") is None or not r.get("date"):
                continue
            site = r.get("site")
            rows.append({
                "name": r["name"], "date": r["date"], "score": r["resolved"], "cost": r.get("cost"),
                "org": ", ".join(_tag(r.get("tags"), "Org")), "models": _tag(r.get("tags"), "Model"),
                "attempts": next(iter(_tag(r.get("tags"), "System")), "").replace("Attempts - ", "") or None,
                "open_model": bool(r.get("os_model")), "open_system": bool(r.get("os_system")),
                "harness": f"mini-SWE-agent {v[0]}" if (v := _tag(r.get("tags"), "Mini")) else None,
                "url": site[0] if isinstance(site, list) and site else site,
            })
        rows.sort(key=lambda r: (r["date"], r["score"]))
        best, history = -1.0, []
        for row in rows:
            if row["score"] > best:
                best = row["score"]
                history.append({"date": row["date"], "score": best, "name": row["name"]})
        fixed = [r for r in rows if r["harness"]]
        boards[board["name"]] = {
            "latest": rows[-1]["date"], "submissions": len(rows), "history": history,
            "top": sorted(rows, key=lambda r: -r["score"])[:20],
            "same_harness": sorted(fixed, key=lambda r: -r["score"])[:20],
        }
    if "Verified" not in boards:
        raise FetchError("SWE-bench leaderboard format changed")
    return boards
