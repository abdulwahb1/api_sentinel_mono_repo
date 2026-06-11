from __future__ import annotations

import json
import logging
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

from flask import Blueprint, current_app, jsonify, request

from app.auth import current_user_id, require_auth
from app.db import get_supabase
from app.services.swagger_parser import parse_openapi


upload_bp = Blueprint("upload", __name__, url_prefix="/api")
log = logging.getLogger("app.upload")


def _json_response(success: bool, data: Any = None, error: Optional[str] = None, status: int = 200):
    return jsonify({"success": success, "data": data, "error": error}), status


def _parse_spec_text(raw: str, filename: Optional[str]) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
    stripped = raw.strip()
    if not stripped:
        return None, "Empty file"

    try:
        return json.loads(stripped), None
    except json.JSONDecodeError:
        pass

    lower_name = (filename or "").lower()
    if lower_name.endswith((".yaml", ".yml")) or stripped.startswith(("swagger:", "openapi:", "---")):
        try:
            import yaml

            parsed = yaml.safe_load(stripped)
            if isinstance(parsed, dict):
                return parsed, None
            return None, "YAML file must contain a mapping at the root"
        except ImportError:
            return None, "YAML upload requires PyYAML (pip install pyyaml)"
        except Exception:
            return None, "Invalid YAML file"

    return None, "Invalid JSON file. Upload Swagger 2.0 / OpenAPI 3.x as .json or .yaml"


def _read_swagger_payload() -> Tuple[Optional[Dict[str, Any]], Optional[str], Optional[str]]:
    if "file" in request.files:
        f = request.files["file"]
        if not f or not f.filename:
            return None, "No file provided", None
        try:
            raw = f.read().decode("utf-8", errors="strict")
            doc, err = _parse_spec_text(raw, f.filename)
            if err:
                return None, err, None
            return doc, None, f.filename
        except UnicodeDecodeError:
            return None, "File must be UTF-8 encoded text", None

    body = request.get_json(silent=True)
    if isinstance(body, dict):
        return body, None, None
    return None, "Request must include a Swagger/OpenAPI file or JSON body", None


def _selected_from_indexes(endpoints: List[Dict[str, Any]], indexes: Any) -> Tuple[Optional[List[Dict[str, Any]]], Optional[str]]:
    if not isinstance(indexes, list):
        return None, "selected_indices must be a list"
    if not 1 <= len(indexes) <= 5:
        return None, "Select between 1 and 5 endpoints"

    selected: List[Dict[str, Any]] = []
    seen: set[int] = set()
    for idx in indexes:
        if not isinstance(idx, int):
            return None, "selected_indices must contain integers only"
        if idx in seen:
            continue
        if idx < 0 or idx >= len(endpoints):
            return None, "selected_indices contains out-of-range values"
        seen.add(idx)
        selected.append(endpoints[idx])

    if not 1 <= len(selected) <= 5:
        return None, "Select between 1 and 5 endpoints"
    return selected, None


@upload_bp.post("/upload")
@require_auth
def upload_swagger():
    try:
        swagger, err, filename = _read_swagger_payload()
        if err:
            return _json_response(False, None, err, 400)

        endpoints = parse_openapi(swagger)
        if not endpoints:
            spec_hint = ""
            if isinstance(swagger.get("swagger"), str):
                spec_hint = " Swagger 2.0 file parsed but no supported endpoints were found."
            elif isinstance(swagger.get("openapi"), str):
                spec_hint = " OpenAPI 3.x file parsed but no supported endpoints were found."
            return _json_response(
                False,
                None,
                "No endpoints found in spec."
                + spec_hint
                + " Supported: GET/POST/PUT/PATCH/DELETE in JSON or YAML.",
                400,
            )

        upload_id = str(uuid.uuid4())

        settings = current_app.config["SETTINGS"]
        supabase = get_supabase()

        user_id = current_user_id()

        record = {
            "id": upload_id,
            "user_id": user_id,
            "raw_content": swagger,
            "filename": filename,
            "endpoints": endpoints,
            "selected_endpoints": [],
            "created_at": datetime.now(timezone.utc).isoformat(),
        }

        supabase.table(settings.uploads_table).insert(record).execute()

        return _json_response(
            True,
            {
                "id": upload_id,
                "endpoints_count": len(endpoints),
                "endpoints": endpoints,
            },
            None,
            201,
        )
    except RuntimeError as e:
        return _json_response(False, None, str(e), 500)
    except Exception:
        log.exception("upload_swagger failed")
        return _json_response(False, None, "Failed to upload Swagger/OpenAPI file", 500)


@upload_bp.post("/upload/<upload_id>/select")
@require_auth
def select_endpoints(upload_id: str):
    try:
        body = request.get_json(silent=True) or {}
        settings = current_app.config["SETTINGS"]
        supabase = get_supabase()

        user_id = current_user_id()
        resp = (
            supabase.table(settings.uploads_table)
            .select("id,endpoints,user_id")
            .eq("id", upload_id)
            .limit(1)
            .execute()
        )
        rows = getattr(resp, "data", None) or []
        if not rows:
            return _json_response(False, None, "Upload not found", 404)

        row = rows[0]
        if row.get("user_id") and row.get("user_id") != user_id:
            return _json_response(False, None, "Upload not found", 404)

        endpoints = row.get("endpoints") or []
        if not isinstance(endpoints, list) or not endpoints:
            return _json_response(False, None, "No parsed endpoints found for this upload", 400)

        selected, err = _selected_from_indexes(endpoints, body.get("selected_indices"))
        if err:
            return _json_response(False, None, err, 400)

        (
            supabase.table(settings.uploads_table)
            .update({"selected_endpoints": selected})
            .eq("id", upload_id)
            .execute()
        )

        return _json_response(
            True,
            {
                "id": upload_id,
                "selected_count": len(selected),
                "selected_endpoints": selected,
            },
            None,
            200,
        )
    except RuntimeError as e:
        return _json_response(False, None, str(e), 500)
    except Exception:
        return _json_response(False, None, "Failed to save selected endpoints", 500)
