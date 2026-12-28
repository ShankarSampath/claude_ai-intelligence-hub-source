from datetime import UTC, datetime

import pytest


@pytest.fixture
def now():
    return datetime(2026, 12, 28, 6, 0, tzinfo=UTC)


@pytest.fixture
def official():
    return {"id": "lab", "name": "Lab blog", "tier": "official", "org": "OpenAI", "public_url": "https://lab.example/notes"}


class FakeResponse:
    def __init__(self, status=200, headers=None, body=None):
        self.status_code, self.headers, self._body = status, headers or {}, body
        self.ok = 200 <= status < 400

    def json(self):
        return self._body


class FakeSession:
    """Replays a list of responses or exceptions and records every request."""

    def __init__(self, replies):
        self.replies, self.calls = list(replies), []

    def get(self, url, **kwargs):
        self.calls.append((url, kwargs))
        reply = self.replies.pop(0)
        if isinstance(reply, Exception):
            raise reply
        return reply
