"""Model catalogue from the MIT-licensed LiteLLM registry, joined with dated facts from content/models.json."""
from __future__ import annotations

import re
from datetime import datetime

from ..http import FetchError
from ..items import make
from ..text import iso

# registry provider -> (organisation, prefix to strip, id pattern that belongs to that organisation)
PROVIDERS = {
    "openai": ("OpenAI", "", r"^(gpt|o\d|chatgpt)"),
    "anthropic": ("Anthropic", "", r"^claude"),
    "gemini": ("Google DeepMind", "gemini/", r"^(gemini|gemma)"),
    "xai": ("xAI", "xai/", r"^grok"),
    "deepseek": ("DeepSeek", "deepseek/", r"^deepseek"),
    "mistral": ("Mistral", "mistral/", r"^(mistral|ministral|magistral|codestral|devstral|voxtral|pixtral)"),
    "meta": ("Meta", "meta/", r"^muse"),
    "dashscope": ("Alibaba Qwen", "dashscope/", r"^(qwen|qwq|qvq)"),
    "moonshot": ("Moonshot AI", "moonshot/", r"^kimi"),
    "zai": ("Z.ai", "zai/", r"^glm"),
    "minimax": ("MiniMax", "minimax/", r"^minimax"),
    "cohere_chat": ("Cohere", "", r"^command"),
    "bedrock_converse": ("Amazon", "", r"^amazon\.nova"),
    "bedrock": ("Amazon", "", r"^amazon\.nova"),
}
MODES = {"chat", "responses", "realtime", "audio_speech", "audio_transcription"}
SKIP = re.compile(r"(-latest|-contributor|-highspeed|-healthcare|-law|-rosalind|search-(?:preview|api)|:|/)|"
                  r"-\d{4}-?\d{2}-?\d{2}|-\d{8}|-(?:0\d|1[0-2])\d{2}$|-\d{4}-preview|-exp\b|-tuning|gemini-gemma|-beta|-experimental|deep-research", re.I)
CAPS = {"tools": "supports_function_calling", "vision": "supports_vision", "reasoning": "supports_reasoning",
        "structured": "supports_response_schema", "computer_use": "supports_computer_use",
        "audio_in": "supports_audio_input", "audio_out": "supports_audio_output", "video_in": "supports_video_input",
        "web_search": "supports_web_search", "caching": "supports_prompt_caching"}


def per_million(value) -> float | None:
    # The registry uses 0 both for "free" and "unknown", so a zero is reported as unknown.
    return round(float(value) * 1_000_000, 4) if value else None


def parse_registry(raw: dict, today: str) -> dict[str, dict]:
    models: dict[str, dict] = {}
    for key, row in raw.items():
        spec = PROVIDERS.get(row.get("litellm_provider", "")) if isinstance(row, dict) else None
        if not spec or row.get("mode") not in MODES:
            continue
        org, prefix, pattern = spec
        name = key.removeprefix(prefix) if prefix else key
        if not re.match(pattern, name, re.I) or SKIP.search(name.removesuffix("-v1:0")):
            continue
        name = name.removeprefix("amazon.").removesuffix("-v1:0")
        retired = row.get("deprecation_date")
        if retired and retired < today:
            continue
        record = {
            "id": name, "org": org, "mode": row["mode"],
            "context": row.get("max_input_tokens"), "max_output": row.get("max_output_tokens"),
            "price_in": per_million(row.get("input_cost_per_token")),
            "price_out": per_million(row.get("output_cost_per_token")),
            "price_cached": per_million(row.get("cache_read_input_token_cost")),
            "caps": sorted(cap for cap, field in CAPS.items() if row.get(field) is True),
            "retires": retired, "price_source": row.get("source"),
        }
        # Keep the priced record when a provider is listed twice (with and without prefix).
        if name not in models or (models[name]["price_in"] is None and record["price_in"] is not None):
            models[name] = record
    if len(models) < 20:
        raise FetchError("Model registry format changed: too few models recognised")
    return models


def join(registry: dict[str, dict], curated: list[dict], first_seen: dict[str, str]) -> list[dict]:
    out = {}
    for mid, row in registry.items():
        out[mid] = row | {"name": mid, "in_registry": True, "tracked": False, "first_seen": first_seen.get(mid)}
    for extra in curated:
        # The registry sometimes uses another ID for the same model.
        base = out.pop(extra.get("registry_id") or extra["id"], {"id": extra["id"], "in_registry": False, "caps": [], "context": None,
                                     "max_output": None, "price_in": None, "price_out": None, "price_cached": None})
        merged = base | {k: v for k, v in extra.items() if k not in {"context", "price_in", "price_out", "caps"}}
        for key in ("context", "price_in", "price_out"):
            if merged.get(key) is None and extra.get(key) is not None:
                merged[key] = extra[key]
        merged["caps"] = sorted(set(merged.get("caps") or []) | set(extra.get("caps", [])))
        merged["tracked"] = True
        out[extra["id"]] = merged
    return sorted(out.values(), key=lambda m: (not m["tracked"], m["org"], m["id"]))


def new_model_items(source: dict, registry: dict[str, dict], seen: dict[str, str], now: datetime) -> list[dict]:
    """Flag IDs that were not there last time. The first run only sets the baseline."""
    today = iso(now)[:10]
    baseline = not seen
    items = []
    for mid, row in registry.items():
        if mid in seen:
            continue
        seen[mid] = today
        if baseline or row["price_in"] is None:
            continue
        price = f"${row['price_in']:g} in / ${row['price_out']:g} out per million tokens" if row["price_out"] else "no output price"
        context = f"{row['context']:,}-token input limit" if row["context"] else "no stated input limit"
        items.append(make(
            source | {"tier": "registry", "org": row["org"]}, title=f"New model ID in the registry: {mid}",
            url=source["public_url"], published=iso(now), first_seen=iso(now), kind="model", org=row["org"], anchor=mid,
            body=f"{mid} from {row['org']} appeared in the LiteLLM registry: {context}, {price}. "
                 "This is an automated detection, not an announcement. Check the provider's own page."))
    return items
