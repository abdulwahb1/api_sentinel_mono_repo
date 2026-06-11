"""
MongoDB document store for bulky artifacts.

Postgres (Supabase) keeps relational metadata (parsed endpoints, report index).
MongoDB stores:
  - swagger_files: raw uploaded OpenAPI/Swagger JSON per upload_id
  - reports: full scan report payloads per report_id
"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict, Optional

from flask import current_app

from app import mongo_db


def _settings():
    return current_app.config["SETTINGS"]


def _swagger_collection():
    settings = _settings()
    return mongo_db.get_mongo_db()[settings.mongodb_swagger_collection]


def _reports_collection():
    settings = _settings()
    return mongo_db.get_mongo_db()[settings.mongodb_reports_collection]


def save_swagger_file(
    upload_id: str,
    content: Dict[str, Any],
    *,
    filename: Optional[str] = None,
    user_id: Optional[str] = None,
) -> None:
    """Persist the raw Swagger/OpenAPI document for an upload."""
    doc = {
        "_id": upload_id,
        "upload_id": upload_id,
        "user_id": user_id,
        "content": content,
        "filename": filename,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    _swagger_collection().replace_one({"_id": upload_id}, doc, upsert=True)


def get_swagger_file(upload_id: str) -> Optional[Dict[str, Any]]:
    doc = _swagger_collection().find_one({"_id": upload_id})
    if not doc:
        return None
    return {
        "upload_id": doc["upload_id"],
        "content": doc.get("content"),
        "filename": doc.get("filename"),
        "created_at": doc.get("created_at"),
    }


def save_report(report: Dict[str, Any]) -> None:
    """Persist the full scan report document."""
    report_id = str(report["id"])
    doc = {**report, "_id": report_id}
    _reports_collection().replace_one({"_id": report_id}, doc, upsert=True)


def get_report(report_id: str) -> Optional[Dict[str, Any]]:
    doc = _reports_collection().find_one({"_id": report_id})
    if not doc:
        return None
    out = dict(doc)
    out["id"] = out.pop("_id")
    return out
