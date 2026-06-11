from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any, Optional
from urllib.parse import urlparse

from flask import Blueprint, current_app, jsonify, request

from app.auth import current_user_id, require_auth
from app.db import get_supabase

env_bp = Blueprint("env_profiles", __name__, url_prefix="/api")


def _json_response(success: bool, data: Any = None, error: Optional[str] = None, status: int = 200):
    return jsonify({"success": success, "data": data, "error": error}), status


def _validate_base_url(value: str) -> Optional[str]:
    url = value.strip().rstrip("/")
    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        return None
    return url


@env_bp.get("/env-profiles")
@require_auth
def list_env_profiles():
    try:
        user_id = current_user_id()
        supabase = get_supabase()
        resp = (
            supabase.table("env_profiles")
            .select("*")
            .eq("user_id", user_id)
            .order("created_at")
            .execute()
        )
        return _json_response(True, getattr(resp, "data", None) or [], None, 200)
    except Exception:
        current_app.logger.exception("list_env_profiles failed")
        return _json_response(False, None, "Failed to load environment profiles", 500)


@env_bp.post("/env-profiles")
@require_auth
def create_env_profile():
    try:
        body = request.get_json(silent=True) or {}
        name = str(body.get("name") or "").strip()
        base_url = _validate_base_url(str(body.get("base_url") or ""))
        is_default = bool(body.get("is_default", False))

        if not name:
            return _json_response(False, None, "name is required", 400)
        if not base_url:
            return _json_response(False, None, "base_url must be a valid http(s) URL", 400)

        user_id = current_user_id()
        supabase = get_supabase()

        if is_default:
            supabase.table("env_profiles").update({"is_default": False}).eq("user_id", user_id).execute()

        record = {
            "id": str(uuid.uuid4()),
            "user_id": user_id,
            "name": name,
            "base_url": base_url,
            "is_default": is_default,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        supabase.table("env_profiles").insert(record).execute()
        return _json_response(True, record, None, 201)
    except Exception:
        current_app.logger.exception("create_env_profile failed")
        return _json_response(False, None, "Failed to create environment profile", 500)


@env_bp.delete("/env-profiles/<profile_id>")
@require_auth
def delete_env_profile(profile_id: str):
    try:
        user_id = current_user_id()
        supabase = get_supabase()
        supabase.table("env_profiles").delete().eq("id", profile_id).eq("user_id", user_id).execute()
        return _json_response(True, {"id": profile_id}, None, 200)
    except Exception:
        current_app.logger.exception("delete_env_profile failed")
        return _json_response(False, None, "Failed to delete environment profile", 500)
