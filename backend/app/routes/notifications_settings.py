from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Optional

from flask import Blueprint, current_app, jsonify, request

from app.auth import current_user_id, require_auth
from app.db import get_supabase

notifications_bp = Blueprint("notifications_settings", __name__, url_prefix="/api")


def _json_response(success: bool, data: Any = None, error: Optional[str] = None, status: int = 200):
    return jsonify({"success": success, "data": data, "error": error}), status


@notifications_bp.get("/notifications/settings")
@require_auth
def get_notification_settings():
    try:
        user_id = current_user_id()
        supabase = get_supabase()
        resp = (
            supabase.table("user_notification_settings")
            .select("*")
            .eq("user_id", user_id)
            .limit(1)
            .execute()
        )
        rows = getattr(resp, "data", None) or []
        return _json_response(True, rows[0] if rows else {"user_id": user_id}, None, 200)
    except Exception:
        current_app.logger.exception("get_notification_settings failed")
        return _json_response(False, None, "Failed to load notification settings", 500)


@notifications_bp.put("/notifications/settings")
@require_auth
def upsert_notification_settings():
    try:
        body = request.get_json(silent=True) or {}
        user_id = current_user_id()
        supabase = get_supabase()

        record = {
            "user_id": user_id,
            "webhook_url": (body.get("webhook_url") or "").strip() or None,
            "slack_webhook_url": (body.get("slack_webhook_url") or "").strip() or None,
            "notify_email": (body.get("notify_email") or "").strip() or None,
            "notify_on_scan_complete": bool(body.get("notify_on_scan_complete", True)),
            "notify_on_gate_failure": bool(body.get("notify_on_gate_failure", True)),
            "updated_at": datetime.now(timezone.utc).isoformat(),
        }
        supabase.table("user_notification_settings").upsert(record).execute()
        return _json_response(True, record, None, 200)
    except Exception:
        current_app.logger.exception("upsert_notification_settings failed")
        return _json_response(False, None, "Failed to save notification settings", 500)
