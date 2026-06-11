from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any, Optional

from flask import Blueprint, current_app, jsonify, request

from app.auth import current_user_id, require_auth
from app.db import get_supabase
from app.services.finding_fingerprint import finding_fingerprint

suppressions_bp = Blueprint("suppressions", __name__, url_prefix="/api")


def _json_response(success: bool, data: Any = None, error: Optional[str] = None, status: int = 200):
    return jsonify({"success": success, "data": data, "error": error}), status


@suppressions_bp.get("/suppressions")
@require_auth
def list_suppressions():
    try:
        user_id = current_user_id()
        supabase = get_supabase()
        resp = (
            supabase.table("finding_suppressions")
            .select("*")
            .eq("user_id", user_id)
            .order("created_at", desc=True)
            .execute()
        )
        return _json_response(True, getattr(resp, "data", None) or [], None, 200)
    except Exception:
        current_app.logger.exception("list_suppressions failed")
        return _json_response(False, None, "Failed to load suppressions", 500)


@suppressions_bp.post("/suppressions")
@require_auth
def create_suppression():
    try:
        body = request.get_json(silent=True) or {}
        finding = body.get("finding")
        fingerprint = str(body.get("fingerprint") or "").strip()
        reason = str(body.get("reason") or "").strip() or None

        if not fingerprint and isinstance(finding, dict):
            fingerprint = finding_fingerprint(finding)
        if not fingerprint:
            return _json_response(False, None, "fingerprint or finding is required", 400)

        user_id = current_user_id()
        supabase = get_supabase()
        record = {
            "id": str(uuid.uuid4()),
            "user_id": user_id,
            "fingerprint": fingerprint,
            "reason": reason,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        supabase.table("finding_suppressions").upsert(record, on_conflict="user_id,fingerprint").execute()
        return _json_response(True, record, None, 201)
    except Exception:
        current_app.logger.exception("create_suppression failed")
        return _json_response(False, None, "Failed to save suppression", 500)


@suppressions_bp.delete("/suppressions/<fingerprint>")
@require_auth
def delete_suppression(fingerprint: str):
    try:
        user_id = current_user_id()
        supabase = get_supabase()
        supabase.table("finding_suppressions").delete().eq("user_id", user_id).eq(
            "fingerprint", fingerprint
        ).execute()
        return _json_response(True, {"fingerprint": fingerprint}, None, 200)
    except Exception:
        current_app.logger.exception("delete_suppression failed")
        return _json_response(False, None, "Failed to remove suppression", 500)
