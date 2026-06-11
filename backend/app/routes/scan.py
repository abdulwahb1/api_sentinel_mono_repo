from __future__ import annotations

import logging
import time
import uuid
from datetime import datetime, timezone
from typing import Any, Optional
from urllib.parse import urlparse

from flask import Blueprint, current_app, jsonify, request

from app.auth import current_user_id, require_auth
from app.db import get_supabase
from app.services import get_generator
from app.storage import save_report
from app.services.classifier import classify_results
from app.services.docker_runner import run_security_tests
from app.services.rate_limit import append_rate_limit_cases, parse_burst_size
from app.services.risk_engine import score_endpoints


scan_bp = Blueprint("scan", __name__, url_prefix="/api")
log = logging.getLogger("app.scan")


# risk_engine emits "MED" but TestCaseGenerator expects "MEDIUM". Map at the
# call site so we don't have to touch risk_engine or any frontend that already
# reads the existing labels.
_RISK_LABEL_FOR_GENERATOR = {"HIGH": "HIGH", "MED": "MEDIUM", "LOW": "LOW"}


def _short(s: Any, limit: int = 80) -> str:
    text = str(s).replace("\n", " ")
    return text if len(text) <= limit else text[:limit] + f"…(+{len(text)-limit})"


def _generate_test_cases(scored_endpoints: list[dict]) -> list[dict]:
    """Attach `test_cases` (list of dicts) to each scored endpoint using the
    CodeT5+ generator. If the generator is unavailable or fails for a given
    endpoint, the endpoint still passes through with an empty test_cases list.
    """
    gen = get_generator()
    if gen is None:
        log.warning("generator unavailable; every endpoint will get empty test_cases")
    enriched: list[dict] = []
    for ep_index, ep in enumerate(scored_endpoints):
        method = str(ep.get("method", "GET"))
        path = str(ep.get("path", "/"))
        risk_label = _RISK_LABEL_FOR_GENERATOR.get(str(ep.get("risk", "")).upper(), "LOW")
        log.info("e%d: scoring %s %s -> %s", ep_index, method, path, ep.get("risk"))

        test_cases: list[dict] = []
        if gen is not None:
            t0 = time.perf_counter()
            try:
                test_cases = gen.generate(method=method, path=path, risk_level=risk_label)
            except Exception:
                log.exception("e%d: generator failed for %s %s", ep_index, method, path)
                test_cases = []
            dt = time.perf_counter() - t0
            log.info(
                "e%d: generated %d cases for %s %s (risk=%s) in %.2fs",
                ep_index, len(test_cases), method, path, risk_label, dt,
            )
            for i, c in enumerate(test_cases):
                log.info(
                    "e%d.c%d: %s @ %s  payload=%s",
                    ep_index, i,
                    c.get("attack_type"),
                    c.get("injection_point"),
                    _short(c.get("payload"), 100),
                )
        enriched.append({**ep, "test_cases": test_cases})
    return enriched


def _json_response(success: bool, data: Any = None, error: Optional[str] = None, status: int = 200):
    return jsonify({"success": success, "data": data, "error": error}), status


def _extract_bearer_auth(body: dict) -> tuple[Optional[dict], Optional[str]]:
    auth = body.get("auth")
    if auth is None:
        return None, None
    if not isinstance(auth, dict):
        return None, "auth must be an object"

    auth_type = str(auth.get("type", "")).strip().lower()
    token = auth.get("token")
    if auth_type and auth_type != "bearer":
        return None, "Only bearer auth is supported"
    if token is not None and not isinstance(token, str):
        return None, "auth.token must be a string"

    token_value = str(token or "").strip()
    if not token_value:
        return None, None
    return {"type": "bearer", "token": token_value}, None


def _extract_base_url(body: dict) -> tuple[Optional[str], Optional[str]]:
    raw = body.get("base_url")
    if raw is None:
        return None, None
    if not isinstance(raw, str):
        return None, "base_url must be a string"

    value = raw.strip().rstrip("/")
    if not value:
        return None, "base_url must not be empty"

    parsed = urlparse(value)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        return None, "base_url must be an absolute http or https URL (e.g. http://localhost:5001)"
    return value, None


def _apply_base_url_override(endpoints: list[Any], base_url: str) -> list[dict]:
    return [{**ep, "base_url": base_url} if isinstance(ep, dict) else ep for ep in endpoints]


@scan_bp.post("/scan")
@require_auth
def trigger_scan():
    """
    Expected payload:
      - upload_id: str (recommended, scans selected_endpoints)
      - OR endpoints: list[{"method","path","..."}] (direct override)
      - base_url: str (optional, overrides target API URL for all endpoints)
      - auth: {"type":"bearer","token":"..."} (required only if selected endpoints need auth)
      - check_rate_limiting: bool (optional, default true — burst traffic per endpoint)
      - rate_limit_burst_size: int (optional, 5–40, default 25)
    """
    try:
        body = request.get_json(silent=True) or {}
        upload_id = body.get("upload_id")
        endpoints = body.get("endpoints")
        base_url_override, base_url_err = _extract_base_url(body)
        bearer_auth, auth_err = _extract_bearer_auth(body)
        if base_url_err:
            return _json_response(False, None, base_url_err, 400)
        if auth_err:
            return _json_response(False, None, auth_err, 400)

        settings = current_app.config["SETTINGS"]
        supabase = get_supabase()
        user_id = current_user_id()

        if upload_id and not endpoints:
            resp = (
                supabase.table(settings.uploads_table)
                .select("id,selected_endpoints,user_id")
                .eq("id", upload_id)
                .limit(1)
                .execute()
            )
            rows = getattr(resp, "data", None) or []
            if not rows:
                return _json_response(False, None, "Upload not found", 404)
            upload_row = rows[0]
            if upload_row.get("user_id") and upload_row.get("user_id") != user_id:
                return _json_response(False, None, "Upload not found", 404)
            endpoints = upload_row.get("selected_endpoints") or []
            if not endpoints:
                return _json_response(
                    False,
                    None,
                    "No selected endpoints found. Select up to 5 endpoints before scanning.",
                    400,
                )

        if not isinstance(endpoints, list) or not endpoints:
            return _json_response(False, None, "No endpoints provided (upload_id or endpoints required)", 400)

        requires_auth = any(bool(ep.get("auth_required")) for ep in endpoints if isinstance(ep, dict))
        if requires_auth and not (bearer_auth and bearer_auth.get("token")):
            return _json_response(
                False,
                None,
                "Selected endpoint(s) require auth. Add Bearer token to continue.",
                400,
            )

        if base_url_override:
            endpoints = _apply_base_url_override(endpoints, base_url_override)

        check_rate_limiting = body.get("check_rate_limiting", True)
        if not isinstance(check_rate_limiting, bool):
            check_rate_limiting = True
        burst_size = parse_burst_size(str(body.get("rate_limit_burst_size") or ""))

        log.info(
            "── SCAN START ── upload=%s endpoints=%d base_url=%s auth=%s rate_limit=%s burst=%d",
            upload_id,
            len(endpoints),
            base_url_override or (endpoints[0].get("base_url") if endpoints else None),
            "set" if bearer_auth else "none",
            check_rate_limiting,
            burst_size,
        )
        scan_t0 = time.perf_counter()

        risks = score_endpoints(endpoints)
        log.info("risk counts: %s", risks.get("counts"))

        # CodeT5+ test-case generation sits between the rule-based risk
        # engine and the docker runner. Each scored endpoint is enriched
        # with a `test_cases` list before being handed off. We write the
        # enriched list back into risks["endpoints"] so it persists inside
        # the existing `risks` jsonb column (no schema change needed).
        enriched_endpoints = _generate_test_cases(risks.get("endpoints", []))
        enriched_endpoints = append_rate_limit_cases(
            enriched_endpoints,
            enabled=check_rate_limiting,
            burst_size=burst_size,
        )
        risks["endpoints"] = enriched_endpoints
        test_cases_total = sum(len(ep.get("test_cases") or []) for ep in enriched_endpoints)
        log.info("generation done: %d test cases across %d endpoints", test_cases_total, len(enriched_endpoints))

        raw_results = run_security_tests(endpoints=enriched_endpoints, risks=risks, auth=bearer_auth)
        classified = classify_results(raw_results)
        classified_meta = classified.get("meta") or {}

        report_id = str(uuid.uuid4())
        target_base_url = base_url_override or (
            endpoints[0].get("base_url") if endpoints else None
        )
        severity_counts = classified_meta.get("severity_counts", {})

        report = {
            "id": report_id,
            "upload_id": upload_id,
            "user_id": user_id,
            "summary": {
                "endpoints_total": len(endpoints),
                "target_base_url": target_base_url,
                "risk_counts": risks.get("counts", {}),
                "test_cases_total": test_cases_total,
                "vulnerabilities_total": classified_meta.get("vulnerabilities_total", 0),
                "severity_counts": severity_counts,
            },
            "risks": risks,
            "results": classified,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }

        save_report(report)

        supabase.table(settings.report_index_table).insert(
            {
                "id": report_id,
                "upload_id": upload_id,
                "user_id": user_id,
                "target_base_url": target_base_url,
                "endpoints_total": len(endpoints),
                "test_cases_total": test_cases_total,
                "vulnerabilities_total": classified_meta.get("vulnerabilities_total", 0),
                "severity_counts": severity_counts,
                "created_at": report["created_at"],
            }
        ).execute()
        log.info(
            "── SCAN DONE ── report=%s cases=%d vulns=%d severity=%s in %.2fs",
            report_id,
            test_cases_total,
            classified_meta.get("vulnerabilities_total", 0),
            classified_meta.get("severity_counts", {}),
            time.perf_counter() - scan_t0,
        )

        return _json_response(True, {"id": report_id, "report": report}, None, 201)
    except RuntimeError as e:
        return _json_response(False, None, str(e), 500)
    except Exception:
        current_app.logger.exception("trigger_scan failed")
        return _json_response(False, None, "Failed to trigger scan", 500)
