"""
Rate-limit probing helpers.

Sends a burst of rapid identical requests to detect missing throttling (429,
Retry-After, X-RateLimit-* headers).
"""
from __future__ import annotations

from typing import Any, Dict, List

DEFAULT_BURST_SIZE = 25
MIN_BURST_SIZE = 5
MAX_BURST_SIZE = 40

_RATE_LIMIT_STATUS = {429, 503}
_RATE_LIMIT_HEADER_PREFIXES = (
    "retry-after",
    "x-ratelimit",
    "x-rate-limit",
    "ratelimit",
    "rate-limit",
)


def parse_burst_size(payload: str | None, default: int = DEFAULT_BURST_SIZE) -> int:
    try:
        value = int(str(payload or "").strip())
    except (TypeError, ValueError):
        value = default
    return max(MIN_BURST_SIZE, min(value, MAX_BURST_SIZE))


def rate_limit_test_case(burst_size: int = DEFAULT_BURST_SIZE) -> Dict[str, str]:
    return {
        "attack_type": "RATE_LIMITING",
        "injection_point": "burst",
        "payload": str(burst_size),
    }


def append_rate_limit_cases(
    endpoints: List[Dict[str, Any]],
    *,
    enabled: bool,
    burst_size: int = DEFAULT_BURST_SIZE,
) -> List[Dict[str, Any]]:
    if not enabled:
        return endpoints

    out: List[Dict[str, Any]] = []
    for ep in endpoints:
        if not isinstance(ep, dict):
            out.append(ep)
            continue
        cases = list(ep.get("test_cases") or [])
        already_has = any(
            isinstance(c, dict)
            and str(c.get("attack_type") or "").upper() == "RATE_LIMITING"
            for c in cases
        )
        if not already_has:
            cases.append(rate_limit_test_case(burst_size))
        out.append({**ep, "test_cases": cases})
    return out


def _is_rate_limit_header(name: str) -> bool:
    lower = name.lower()
    return any(lower.startswith(prefix) for prefix in _RATE_LIMIT_HEADER_PREFIXES)


def summarize_burst_responses(responses: List[Dict[str, Any]]) -> Dict[str, Any]:
    status_histogram: Dict[str, int] = {}
    success = 0
    rate_limited = 0
    throttled_other = 0
    errors = 0
    rate_limit_headers: List[str] = []
    first_rate_limit_at: int | None = None
    elapsed_total = 0

    for index, res in enumerate(responses, start=1):
        elapsed_total += int(res.get("elapsed_ms") or 0)
        if res.get("error"):
            errors += 1
            status_histogram["error"] = status_histogram.get("error", 0) + 1
            continue

        status = int(res.get("status_code") or 0)
        key = str(status)
        status_histogram[key] = status_histogram.get(key, 0) + 1

        if 200 <= status < 300:
            success += 1
        elif status in _RATE_LIMIT_STATUS:
            if status == 429:
                rate_limited += 1
            else:
                throttled_other += 1
            if first_rate_limit_at is None:
                first_rate_limit_at = index

        for header_name in res.get("response_headers") or {}:
            if _is_rate_limit_header(header_name) and header_name not in rate_limit_headers:
                rate_limit_headers.append(header_name)

    total = len(responses)
    return {
        "request_count": total,
        "success": success,
        "rate_limited": rate_limited,
        "throttled_other": throttled_other,
        "errors": errors,
        "status_codes": status_histogram,
        "rate_limit_headers": rate_limit_headers,
        "first_rate_limit_at": first_rate_limit_at,
        "elapsed_ms_total": elapsed_total,
    }


def burst_response_summary_text(stats: Dict[str, Any]) -> str:
    codes = stats.get("status_codes") or {}
    parts = [f"{code}×{count}" for code, count in sorted(codes.items(), key=lambda x: x[0])]
    return (
        f"burst {stats.get('request_count', 0)} requests: "
        + (", ".join(parts) if parts else "no responses")
    )
