from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Optional

from flask import Blueprint, current_app, jsonify

from app.db import get_supabase
from app.storage import get_report

public_bp = Blueprint("public_report", __name__, url_prefix="/api")


def _json_response(success: bool, data: Any = None, error: Optional[str] = None, status: int = 200):
    return jsonify({"success": success, "data": data, "error": error}), status


@public_bp.get("/public/report/<share_token>")
def get_public_report(share_token: str):
    """Read-only report access via share token (no auth)."""
    try:
        supabase = get_supabase()
        settings = current_app.config["SETTINGS"]

        resp = (
            supabase.table(settings.reports_table)
            .select("id,share_enabled,share_expires_at")
            .eq("share_token", share_token)
            .limit(1)
            .execute()
        )
        rows = getattr(resp, "data", None) or []
        if not rows:
            return _json_response(False, None, "Share link not found", 404)

        row = rows[0]
        if not row.get("share_enabled"):
            return _json_response(False, None, "Share link is disabled", 403)

        expires = row.get("share_expires_at")
        if expires:
            try:
                exp_dt = datetime.fromisoformat(str(expires).replace("Z", "+00:00"))
                if exp_dt < datetime.now(timezone.utc):
                    return _json_response(False, None, "Share link has expired", 403)
            except ValueError:
                pass

        report = get_report(row["id"])
        if not report:
            return _json_response(False, None, "Report not found", 404)

        # Strip user_id from public payload
        public_report = {k: v for k, v in report.items() if k != "user_id"}
        return _json_response(True, public_report, None, 200)
    except Exception:
        current_app.logger.exception("get_public_report failed")
        return _json_response(False, None, "Failed to load shared report", 500)
