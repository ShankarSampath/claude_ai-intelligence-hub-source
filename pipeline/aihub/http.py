"""Polite HTTP: identifies itself, spaces requests per host, honours Retry-After and ETags."""
from __future__ import annotations

import os
import threading
import time
from collections import defaultdict
from datetime import UTC, datetime
from email.utils import parsedate_to_datetime
from urllib.parse import urlsplit

import requests

USER_AGENT = "ai-intelligence-hub/1.0 (personal research dashboard; feed reader)"
MIN_INTERVAL = {"export.arxiv.org": 3.1, "api.github.com": 0.5}  # arXiv asks for 1 request / 3 s
RETRYABLE = {429, 500, 502, 503, 504}
MAX_WAIT = 60


class FetchError(Exception):
    """A source could not be read. The message is shown on the status page."""


class NotModified(Exception):
    """The source has not changed since the last successful read."""


class Http:
    def __init__(self, etags: dict | None = None, session=None, sleep=time.sleep, clock=time.monotonic):
        self.etags = etags if etags is not None else {}
        self.session = session or requests.Session()
        self.sleep = sleep
        self.clock = clock
        self._last: dict[str, float] = {}
        self._locks: dict[str, threading.Lock] = defaultdict(threading.Lock)

    def _pace(self, host: str) -> None:
        gap = MIN_INTERVAL.get(host, 0.2)
        with self._locks[host]:  # sources run in parallel, but each host still sees spaced requests
            if host in self._last:
                wait = gap - (self.clock() - self._last[host])
                if wait > 0:
                    self.sleep(wait)
            self._last[host] = self.clock()

    def _headers(self, host: str) -> dict:
        headers = {"User-Agent": USER_AGENT, "Accept": "*/*"}
        token = os.environ.get("GITHUB_TOKEN")
        if host == "api.github.com":
            headers["Accept"] = "application/vnd.github+json"
            headers["X-GitHub-Api-Version"] = "2022-11-28"
            if token:
                headers["Authorization"] = f"Bearer {token}"
        return headers

    def get(self, url: str, params: dict | None = None, headers: dict | None = None,
            conditional: bool = False, attempts: int = 3) -> requests.Response:
        host = urlsplit(url).netloc
        merged = self._headers(host) | (headers or {})
        if conditional and url in self.etags:
            merged["If-None-Match"] = self.etags[url]
        problem = "no response"
        for attempt in range(attempts):
            self._pace(host)
            try:
                resp = self.session.get(url, params=params, headers=merged, timeout=30)
            except requests.exceptions.ProxyError as exc:  # a proxy that refuses a host will refuse it again
                raise FetchError(f"The network proxy refused {host}") from exc
            except requests.RequestException as exc:
                problem = f"{type(exc).__name__} contacting {host}"
                resp = None
            if resp is not None:
                if resp.status_code == 304:
                    raise NotModified(url)
                if resp.ok:
                    if conditional and resp.headers.get("ETag"):
                        self.etags[url] = resp.headers["ETag"]
                    return resp
                problem = f"HTTP {resp.status_code} from {host}"
                limited = resp.status_code == 403 and resp.headers.get("X-RateLimit-Remaining") == "0"
                if limited:
                    raise FetchError(f"Rate limit reached at {host}")
                if resp.status_code not in RETRYABLE:
                    raise FetchError(problem)
            if attempt < attempts - 1:
                self.sleep(self._wait(resp, attempt))
        raise FetchError(f"{problem} after {attempts} attempts")

    @staticmethod
    def _wait(resp, attempt: int) -> float:
        value = resp.headers.get("Retry-After") if resp is not None else None
        if value:
            try:
                return min(MAX_WAIT, max(0, float(value)))
            except ValueError:
                try:
                    delta = parsedate_to_datetime(value) - datetime.now(UTC)
                    return min(MAX_WAIT, max(0, delta.total_seconds()))
                except (TypeError, ValueError):
                    pass
        return min(MAX_WAIT, 2 ** attempt)
