from __future__ import annotations

import logging
import os
from typing import Any, List, Optional

from flask import Blueprint, current_app, jsonify, request

from app.routes.scan import (
    _apply_base_url_override,
    _extract_base_url,
    _extract_bearer_auth,
)
from app.services.scan_pipeline import evaluate_ci_gate, execute_scan


ci_bp = Blueprint("ci", __name__, url_prefix="/api")
log = logging.getLogger("app.ci")


def _json_response(success: bool, data: Any = None, error: Optional[str] = None, status: int = 200):
    return jsonify({"success": success, "data": data, "error": error}), status


def _verify_ci_token() -> bool:
    expected = os.getenv("CI_SCAN_TOKEN", "").strip()
    if not expected:
        return False
    provided = request.headers.get("X-API-Sentinel-Token", "").strip()
    return bool(provided) and provided == expected


@ci_bp.post("/ci/scan")
def ci_scan():
    """
    CI/CD scan gate. Requires header X-API-Sentinel-Token matching CI_SCAN_TOKEN.

    Body:
      - endpoints: list (required)
      - base_url: str (optional)
      - auth: bearer object (optional)
      - check_rate_limiting: bool (default false for speed in CI)
      - fail_on_severity: list (default ["CRITICAL","HIGH"])
      - max_vulnerabilities: int (optional)
      - persist: bool (default false — no DB write in CI)
    """
    if not _verify_ci_token():
        return _json_response(False, None, "Invalid or missing CI token", 401)

    try:
        body = request.get_json(silent=True) or {}
        endpoints = body.get("endpoints")
        base_url_override, base_url_err = _extract_base_url(body)
        bearer_auth, auth_err = _extract_bearer_auth(body)
        if base_url_err:
            return _json_response(False, None, base_url_err, 400)
        if auth_err:
            return _json_response(False, None, auth_err, 400)

        if not isinstance(endpoints, list) or not endpoints:
            return _json_response(False, None, "endpoints list is required", 400)

        requires_auth = any(
            bool(ep.get("auth_required")) for ep in endpoints if isinstance(ep, dict)
        )
        if requires_auth and not (bearer_auth and bearer_auth.get("token")):
            return _json_response(
                False,
                None,
                "Selected endpoint(s) require auth. Add Bearer token.",
                400,
            )

        if base_url_override:
            endpoints = _apply_base_url_override(endpoints, base_url_override)

        check_rate_limiting = body.get("check_rate_limiting", False)
        persist = body.get("persist", False)
        fail_on = body.get("fail_on_severity")
        if fail_on is not None and not isinstance(fail_on, list):
            return _json_response(False, None, "fail_on_severity must be a list", 400)

        max_vulns = body.get("max_vulnerabilities")
        if max_vulns is not None and not isinstance(max_vulns, int):
            return _json_response(False, None, "max_vulnerabilities must be an integer", 400)

        log.info("── CI SCAN ── endpoints=%d persist=%s", len(endpoints), persist)

        report = execute_scan(
            endpoints=endpoints,
            bearer_auth=bearer_auth,
            base_url_override=base_url_override,
            check_rate_limiting=bool(check_rate_limiting),
            persist=bool(persist),
            supabase=None,
            user_id=None,
        )

        gate = evaluate_ci_gate(
            report,
            fail_on_severity=fail_on,
            max_vulnerabilities=max_vulns,
        )

        status = 201 if gate["passed"] else 422
        return _json_response(
            True,
            {
                "id": report["id"],
                "report": report,
                "gate": gate,
            },
            None if gate["passed"] else "; ".join(gate["reasons"]),
            status,
        )
    except Exception:
        current_app.logger.exception("ci_scan failed")
        return _json_response(False, None, "CI scan failed", 500)
