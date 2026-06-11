from __future__ import annotations

from typing import Any, Optional

from flask import Blueprint, jsonify

from app.auth import current_user_id, require_auth
from app.storage import get_report


report_bp = Blueprint("report", __name__, url_prefix="/api")


def _json_response(success: bool, data: Any = None, error: Optional[str] = None, status: int = 200):
    return jsonify({"success": success, "data": data, "error": error}), status


@report_bp.get("/report/<report_id>")
@require_auth
def get_report_route(report_id: str):
    try:
        user_id = current_user_id()
        report = get_report(report_id)
        if not report:
            return _json_response(False, None, "Report not found", 404)

        report_user_id = report.get("user_id")
        if report_user_id and report_user_id != user_id:
            return _json_response(False, None, "Report not found", 404)

        return _json_response(True, report, None, 200)
    except RuntimeError as e:
        return _json_response(False, None, str(e), 500)
    except Exception:
        return _json_response(False, None, "Failed to fetch report", 500)
