from __future__ import annotations

import logging
from typing import Any, Optional
from urllib.parse import urlparse

from flask import Blueprint, current_app, jsonify, request

from app.auth import current_user_id, require_auth
from app.db import get_supabase
from app.services.rate_limit import parse_burst_size
from app.services.scan_pipeline import execute_scan


scan_bp = Blueprint("scan", __name__, url_prefix="/api")
log = logging.getLogger("app.scan")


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
        env_profile_id = body.get("env_profile_id")
        env_profile_name = None
        if env_profile_id:
            prof_resp = (
                supabase.table("env_profiles")
                .select("id,name,base_url")
                .eq("id", env_profile_id)
                .eq("user_id", user_id)
                .limit(1)
                .execute()
            )
            prof_rows = getattr(prof_resp, "data", None) or []
            if prof_rows:
                env_profile_name = prof_rows[0].get("name")
                if not base_url_override:
                    base_url_override = prof_rows[0].get("base_url")
                    endpoints = _apply_base_url_override(endpoints, base_url_override)

        report = execute_scan(
            endpoints=endpoints,
            bearer_auth=bearer_auth,
            upload_id=upload_id,
            user_id=user_id,
            base_url_override=base_url_override,
            check_rate_limiting=check_rate_limiting,
            rate_limit_burst_size=burst_size,
            persist=True,
            supabase=supabase,
            settings=settings,
            env_profile_id=str(env_profile_id) if env_profile_id else None,
            env_profile_name=env_profile_name,
        )

        return _json_response(True, {"id": report["id"], "report": report}, None, 201)
    except RuntimeError as e:
        return _json_response(False, None, str(e), 500)
    except Exception:
        current_app.logger.exception("trigger_scan failed")
        return _json_response(False, None, "Failed to trigger scan", 500)
