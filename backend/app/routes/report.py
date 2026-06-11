from __future__ import annotations

from typing import Any, Optional

from flask import Blueprint, current_app, jsonify

from app.db import get_supabase


report_bp = Blueprint("report", __name__, url_prefix="/api")


def _json_response(success: bool, data: Any = None, error: Optional[str] = None, status: int = 200):
    return jsonify({"success": success, "data": data, "error": error}), status


@report_bp.get("/report/<report_id>")
def get_report(report_id: str):
    try:
        settings = current_app.config["SETTINGS"]
        supabase = get_supabase()

        resp = supabase.table(settings.reports_table).select("*").eq("id", report_id).limit(1).execute()
        rows = getattr(resp, "data", None) or []
        if not rows:
            return _json_response(False, None, "Report not found", 404)

        return _json_response(True, rows[0], None, 200)
    except RuntimeError as e:
        return _json_response(False, None, str(e), 500)
    except Exception:
        return _json_response(False, None, "Failed to fetch report", 500)
