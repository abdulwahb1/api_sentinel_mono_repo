from __future__ import annotations

from typing import Any, Optional

from flask import Blueprint, current_app, jsonify, request

from app.auth import current_user_id, require_auth
from app.db import get_supabase

inventory_bp = Blueprint("inventory", __name__, url_prefix="/api")


def _json_response(success: bool, data: Any = None, error: Optional[str] = None, status: int = 200):
    return jsonify({"success": success, "data": data, "error": error}), status


def _spec_version(raw_content: Any) -> Optional[str]:
    if not isinstance(raw_content, dict):
        return None
    if isinstance(raw_content.get("openapi"), str):
        return f"OpenAPI {raw_content['openapi']}"
    if isinstance(raw_content.get("swagger"), str):
        return f"Swagger {raw_content['swagger']}"
    info = raw_content.get("info")
    if isinstance(info, dict) and isinstance(info.get("version"), str):
        return info["version"]
    return None


def _spec_title(raw_content: Any, filename: Optional[str]) -> str:
    if isinstance(raw_content, dict):
        info = raw_content.get("info")
        if isinstance(info, dict) and isinstance(info.get("title"), str):
            return info["title"]
    return filename or "Untitled API"


@inventory_bp.get("/inventory")
@require_auth
def list_inventory():
    try:
        user_id = current_user_id()
        supabase = get_supabase()
        settings = current_app.config["SETTINGS"]

        uploads_resp = (
            supabase.table(settings.uploads_table)
            .select("id,filename,raw_content,endpoints,created_at")
            .eq("user_id", user_id)
            .order("created_at", desc=True)
            .execute()
        )
        uploads = getattr(uploads_resp, "data", None) or []

        reports_resp = (
            supabase.table(settings.report_index_table)
            .select("id,upload_id,target_base_url,vulnerabilities_total,created_at")
            .eq("user_id", user_id)
            .order("created_at", desc=True)
            .execute()
        )
        reports = getattr(reports_resp, "data", None) or []

        latest_by_upload: dict[str, dict] = {}
        for report in reports:
            upload_id = report.get("upload_id")
            if upload_id and upload_id not in latest_by_upload:
                latest_by_upload[upload_id] = report

        items = []
        for upload in uploads:
            upload_id = upload.get("id")
            endpoints = upload.get("endpoints") or []
            latest = latest_by_upload.get(upload_id) if upload_id else None
            raw = upload.get("raw_content")
            items.append(
                {
                    "upload_id": upload_id,
                    "title": _spec_title(raw, upload.get("filename")),
                    "filename": upload.get("filename"),
                    "spec_version": _spec_version(raw),
                    "endpoints_count": len(endpoints) if isinstance(endpoints, list) else 0,
                    "uploaded_at": upload.get("created_at"),
                    "last_scan_at": latest.get("created_at") if latest else None,
                    "last_scan_id": latest.get("id") if latest else None,
                    "last_target_url": latest.get("target_base_url") if latest else None,
                    "last_vulnerabilities": latest.get("vulnerabilities_total") if latest else None,
                }
            )

        return _json_response(True, {"items": items, "total": len(items)}, None, 200)
    except Exception:
        current_app.logger.exception("list_inventory failed")
        return _json_response(False, None, "Failed to load API inventory", 500)
