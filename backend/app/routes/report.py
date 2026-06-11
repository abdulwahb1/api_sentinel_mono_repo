from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

from flask import Blueprint, current_app, jsonify, request

from app.auth import current_user_id, require_auth
from app.db import get_supabase
from app.storage import get_report


report_bp = Blueprint("report", __name__, url_prefix="/api")


def _json_response(success: bool, data: Any = None, error: Optional[str] = None, status: int = 200):
    return jsonify({"success": success, "data": data, "error": error}), status


def _owns_report(report: dict, user_id: str) -> bool:
    report_user_id = report.get("user_id")
    return not report_user_id or report_user_id == user_id


@report_bp.get("/report/<report_id>")
@require_auth
def get_report_route(report_id: str):
    try:
        user_id = current_user_id()
        report = get_report(report_id)
        if not report:
            return _json_response(False, None, "Report not found", 404)

        if not _owns_report(report, user_id):
            return _json_response(False, None, "Report not found", 404)

        return _json_response(True, report, None, 200)
    except RuntimeError as e:
        return _json_response(False, None, str(e), 500)
    except Exception:
        return _json_response(False, None, "Failed to fetch report", 500)


@report_bp.post("/report/<report_id>/share")
@require_auth
def enable_report_share(report_id: str):
    try:
        user_id = current_user_id()
        body = request.get_json(silent=True) or {}
        report = get_report(report_id)
        if not report or not _owns_report(report, user_id):
            return _json_response(False, None, "Report not found", 404)

        expires_days = body.get("expires_days")
        share_token = str(uuid.uuid4())
        expires_at = None
        if isinstance(expires_days, int) and expires_days > 0:
            expires_at = (datetime.now(timezone.utc) + timedelta(days=expires_days)).isoformat()

        settings = current_app.config["SETTINGS"]
        supabase = get_supabase()
        supabase.table(settings.reports_table).update(
            {
                "share_token": share_token,
                "share_enabled": True,
                "share_expires_at": expires_at,
            }
        ).eq("id", report_id).execute()

        return _json_response(
            True,
            {
                "report_id": report_id,
                "share_token": share_token,
                "share_enabled": True,
                "share_expires_at": expires_at,
            },
            None,
            200,
        )
    except Exception:
        current_app.logger.exception("enable_report_share failed")
        return _json_response(False, None, "Failed to create share link", 500)


@report_bp.delete("/report/<report_id>/share")
@require_auth
def disable_report_share(report_id: str):
    try:
        user_id = current_user_id()
        report = get_report(report_id)
        if not report or not _owns_report(report, user_id):
            return _json_response(False, None, "Report not found", 404)

        settings = current_app.config["SETTINGS"]
        supabase = get_supabase()
        supabase.table(settings.reports_table).update(
            {"share_enabled": False}
        ).eq("id", report_id).execute()

        return _json_response(True, {"report_id": report_id, "share_enabled": False}, None, 200)
    except Exception:
        current_app.logger.exception("disable_report_share failed")
        return _json_response(False, None, "Failed to disable share link", 500)
