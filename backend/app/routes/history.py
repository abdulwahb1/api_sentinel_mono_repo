from __future__ import annotations

from typing import Any, Optional

from flask import Blueprint, current_app, jsonify, request

from app.auth import current_user_id, require_auth
from app.db import get_supabase


history_bp = Blueprint("history", __name__, url_prefix="/api")


def _json_response(success: bool, data: Any = None, error: Optional[str] = None, status: int = 200):
    return jsonify({"success": success, "data": data, "error": error}), status


@history_bp.get("/history")
@require_auth
def list_history():
    try:
        settings = current_app.config["SETTINGS"]
        supabase = get_supabase()
        user_id = current_user_id()

        try:
            limit = int(request.args.get("limit", 20))
        except (TypeError, ValueError):
            limit = 20
        try:
            offset = int(request.args.get("offset", 0))
        except (TypeError, ValueError):
            offset = 0

        limit = max(1, min(limit, 100))
        offset = max(0, offset)

        resp = (
            supabase.table(settings.report_index_table)
            .select("*", count="exact")
            .eq("user_id", user_id)
            .order("created_at", desc=True)
            .range(offset, offset + limit - 1)
            .execute()
        )
        rows = getattr(resp, "data", None) or []
        total = getattr(resp, "count", None)
        if total is None:
            total = len(rows)

        return _json_response(True, {"items": rows, "total": total}, None, 200)
    except RuntimeError as e:
        return _json_response(False, None, str(e), 500)
    except Exception:
        current_app.logger.exception("list_history failed")
        return _json_response(False, None, "Failed to load scan history", 500)
