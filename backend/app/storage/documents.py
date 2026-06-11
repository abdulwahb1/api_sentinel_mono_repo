"""
Supabase (Postgres) storage for bulky artifacts.

  - uploads.raw_content: raw uploaded OpenAPI/Swagger JSON
  - reports: full scan report payloads (summary, risks, results)
"""
from __future__ import annotations

from typing import Any, Dict, Optional

from flask import current_app

from app.db import get_supabase


def _settings():
    return current_app.config["SETTINGS"]


def save_report(report: Dict[str, Any]) -> None:
    """Persist the full scan report document."""
    settings = _settings()
    get_supabase().table(settings.reports_table).insert(
        {
            "id": report["id"],
            "upload_id": report.get("upload_id"),
            "user_id": report.get("user_id"),
            "summary": report["summary"],
            "risks": report["risks"],
            "results": report["results"],
            "created_at": report.get("created_at"),
        }
    ).execute()


def get_report(report_id: str) -> Optional[Dict[str, Any]]:
    settings = _settings()
    resp = (
        get_supabase()
        .table(settings.reports_table)
        .select("id,upload_id,user_id,summary,risks,results,created_at")
        .eq("id", report_id)
        .limit(1)
        .execute()
    )
    rows = getattr(resp, "data", None) or []
    if not rows:
        return None
    row = rows[0]
    return {
        "id": row["id"],
        "upload_id": row.get("upload_id"),
        "user_id": row.get("user_id"),
        "summary": row.get("summary"),
        "risks": row.get("risks"),
        "results": row.get("results"),
        "created_at": row.get("created_at"),
    }
