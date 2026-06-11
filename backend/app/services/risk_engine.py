from __future__ import annotations

from typing import Any, Dict, List


SENSITIVE_KEYWORDS = {
    "auth",
    "login",
    "token",
    "password",
    "secret",
    "admin",
    "billing",
    "payment",
    "card",
    "invoice",
    "user",
    "users",
}


def _risk_for_endpoint(ep: Dict[str, Any]) -> str:
    method = str(ep.get("method", "")).upper()
    path = str(ep.get("path", "")).lower()

    if method in {"POST", "PUT", "PATCH", "DELETE"}:
        mutating = True
    else:
        mutating = False

    sensitive = any(k in path for k in SENSITIVE_KEYWORDS)

    if mutating and sensitive:
        return "HIGH"
    if mutating or sensitive:
        return "MED"
    return "LOW"


def score_endpoints(endpoints: List[Dict[str, Any]]) -> Dict[str, Any]:
    scored: List[Dict[str, Any]] = []
    counts = {"HIGH": 0, "MED": 0, "LOW": 0}

    for ep in endpoints:
        if not isinstance(ep, dict):
            continue
        risk = _risk_for_endpoint(ep)
        counts[risk] += 1
        scored.append({**ep, "risk": risk})

    return {"endpoints": scored, "counts": counts}
