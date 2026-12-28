"""Small text and date helpers shared by the collectors."""
from __future__ import annotations

import hashlib
import html
import re
from datetime import UTC, datetime
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

TRACKING = re.compile(r"^(utm_|fbclid|gclid|mc_|ref$|ref_|source$|campaign)", re.I)


def clean(value: str | None, limit: int | None = None) -> str:
    """Strip markup and collapse whitespace; cut at a sentence or word if over limit."""
    if not value:
        return ""
    text = re.sub(r"<(script|style)\b.*?</\1>", " ", value, flags=re.S | re.I)
    text = re.sub(r"<[^>]+>", " ", text)
    text = re.sub(r"\s+", " ", html.unescape(text)).strip()
    text = re.sub(r"\s+([.,;:!?])", r"\1", text)
    if limit and len(text) > limit:
        cut = text[:limit]
        stop = max(cut.rfind(". "), cut.rfind("? "), cut.rfind("! "))
        text = cut[: stop + 1] if stop > limit * 0.5 else cut.rsplit(" ", 1)[0].rstrip(",;:") + "…"
    return text


def strip_markdown(value: str) -> str:
    text = re.sub(r"!\[[^\]]*\]\([^)]*\)", "", value)
    text = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", text)
    text = re.sub(r"[*`]{1,3}([^*`]+)[*`]{1,3}", r"\1", text)
    text = re.sub(r"(?<!\w)_([^_]+)_(?!\w)", r"\1", text)  # but keep names such as stop_reason
    return clean(text)


def canonical_url(url: str) -> str:
    parts = urlsplit(url.strip())
    host = parts.netloc.lower().removeprefix("www.")
    path = re.sub(r"/{2,}", "/", parts.path).rstrip("/")
    if host in {"arxiv.org", "export.arxiv.org"}:
        host = "arxiv.org"
        path = re.sub(r"^/(?:pdf|html)/", "/abs/", path)
        path = re.sub(r"(?:v\d+)?(?:\.pdf)?$", "", path)
    query = urlencode([(k, v) for k, v in parse_qsl(parts.query) if not TRACKING.match(k)])
    return urlunsplit(("https", host, path, query, ""))


def item_id(url: str, extra: str = "") -> str:
    return hashlib.sha256(f"{canonical_url(url)}|{extra}".encode()).hexdigest()[:14]


def iso(dt: datetime) -> str:
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def parse_iso(value: str) -> datetime:
    dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
    return dt if dt.tzinfo else dt.replace(tzinfo=UTC)


def now() -> datetime:
    return datetime.now(UTC)
