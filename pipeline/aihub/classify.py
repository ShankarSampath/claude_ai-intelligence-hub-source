"""Rule-based topics, relevance and priority. Every score carries the reason that produced it."""
from __future__ import annotations

import math
import re
from functools import lru_cache
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]
ROLES = {"agent": "AI Agent Engineer", "eval": "AI Evaluation Engineer", "voice": "Voice AI Engineer"}
CLASSES = ["Critical breakthrough", "Major release", "Important update", "Interesting research",
           "Experimental project", "General industry news"]
LAUNCH = re.compile(r"\b(introducing|announcing|launch(?:es|ed|ing)?|releas(?:e|es|ed|ing)|now available|"
                    r"general(?:ly)? availab|unveil)", re.I)
MODEL_NAME = re.compile(r"\b(claude (?:opus|sonnet|haiku|fable|mythos)|gpt-?\d|gemini|gemma|deepseek|qwen|llama|muse|"
                        r"mistral|voxtral|grok|nemotron|phi-?\d|kimi|glm-?\d|command)\b[\w .-]*\d", re.I)


@lru_cache
def taxonomy() -> dict:
    data = yaml.safe_load((ROOT / "config/taxonomy.yaml").read_text())
    for topic in data["topics"]:
        topic["regex"] = re.compile("|".join(topic["patterns"]), re.I)
    data["org_regex"] = {k: re.compile("|".join(v), re.I) for k, v in data["organisations"].items()}
    return data


def _join(labels: list[str]) -> str:
    return labels[0] if len(labels) == 1 else ", ".join(labels[:-1]) + " and " + labels[-1]


def relevance(title: str, body: str) -> tuple[list[str], dict]:
    hits = []
    for topic in taxonomy()["topics"]:
        if topic["regex"].search(title):
            hits.append((topic, 1.0))
        elif topic["regex"].search(body or ""):
            hits.append((topic, 0.5))
    scores = {}
    for role, label in ROLES.items():
        parts = sorted(((t["weights"][role] * w, t["label"], w) for t, w in hits if t["weights"][role]),
                       key=lambda p: -p[0])
        # Each extra match adds less, so 10 stays rare and long abstracts do not all look essential.
        score = round(10 * (1 - math.exp(-sum(p[0] for p in parts) / 7)))
        if not parts:
            why = f"No {label} topics matched."
        else:
            head = [p[1] for p in parts if p[2] == 1.0][:3]
            text = [p[1] for p in parts if p[2] == 0.5][:3]
            bits = ([f"{_join(head)} in the headline"] if head else []) + \
                   ([f"{_join(text)} in the text"] if text else [])
            why = "Matched " + "; ".join(bits) + "."
        scores[role] = {"score": score, "why": why}
    return [t["id"] for t, _ in hits], scores


def organisation(text: str, default: str = "") -> str:
    for name, regex in taxonomy()["org_regex"].items():
        if regex.search(text):
            return name
    return default


def kind_of(title: str, topics: list[str]) -> str:
    if LAUNCH.search(title) and MODEL_NAME.search(title):
        return "model"
    if {"voice", "duplex"} & set(topics):
        return "voice"
    if {"evaluation", "benchmarks", "judge", "trajectory"} & set(topics):
        return "eval"
    if {"agents", "frameworks", "mcp", "a2a", "multi-agent", "computer-use", "coding-agents"} & set(topics):
        return "agent"
    return "company"


def classify(kind: str, tier: str, title: str, scores: dict) -> tuple[str, str]:
    """Return (class, reason). 'Critical breakthrough' needs human or model review, so rules never give it."""
    top = max(s["score"] for s in scores.values())
    if kind == "paper":
        return "Interesting research", "Research paper; results have not been independently checked here."
    if kind == "repo":
        return "Experimental project", "Newly trending repository; popularity is not proof of quality."
    if kind == "model" and tier == "official":
        return "Major release", "The developer announced a named model."
    if tier == "official" and LAUNCH.search(title) and top >= 6:
        return "Major release", "Official launch in one of your focus areas."
    if tier == "official" and top >= 5:
        return "Important update", "Official update in one of your focus areas."
    if tier != "official" and top >= 7:
        return "Important update", "Strong match with your focus areas, but reported second hand."
    return "General industry news", "Limited overlap with your focus areas."
