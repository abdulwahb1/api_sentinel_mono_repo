"""Outbound notifications: webhooks, Slack, email (when SMTP configured)."""
from __future__ import annotations

import json
import logging
import os
import smtplib
import uuid
from datetime import datetime, timedelta, timezone
from email.mime.text import MIMEText
from typing import Any, Dict, Optional

import httpx

log = logging.getLogger("app.notifications")

_DEFAULT_SHARE_EXPIRY_DAYS = 7


def _post_json(url: str, payload: Dict[str, Any], timeout: float = 8.0) -> bool:
    try:
        resp = httpx.post(url, json=payload, timeout=timeout)
        if resp.status_code >= 400:
            log.warning("webhook %s returned %s", url, resp.status_code)
            return False
        return True
    except Exception:
        log.exception("webhook POST failed: %s", url)
        return False


def _post_slack(url: str, text: str) -> bool:
    try:
        resp = httpx.post(url, json={"text": text}, timeout=8.0)
        return resp.status_code < 400
    except Exception:
        log.exception("slack webhook failed")
        return False


def _send_email(to: str, subject: str, body: str) -> bool:
    host = os.getenv("SMTP_HOST", "").strip()
    port = int(os.getenv("SMTP_PORT", "587") or "587")
    user = os.getenv("SMTP_USER", "").strip()
    password = os.getenv("SMTP_PASSWORD", "").strip()
    from_addr = os.getenv("SMTP_FROM", user).strip()

    if not host or not to:
        log.info("email skipped (SMTP_HOST or recipient not configured)")
        return False

    try:
        msg = MIMEText(body)
        msg["Subject"] = subject
        msg["From"] = from_addr
        msg["To"] = to
        with smtplib.SMTP(host, port, timeout=10) as server:
            if user and password:
                server.starttls()
                server.login(user, password)
            server.sendmail(from_addr, [to], msg.as_string())
        return True
    except Exception:
        log.exception("email send failed")
        return False


def _frontend_base_url() -> str:
    return (
        os.getenv("FRONTEND_URL", os.getenv("PUBLIC_SITE_URL", "http://localhost:3000"))
        .strip()
        .rstrip("/")
    )


def _public_share_url(share_token: str) -> str:
    return f"{_frontend_base_url()}/share/{share_token}"


def _share_link_still_valid(expires_at: Any) -> bool:
    if not expires_at:
        return True
    try:
        exp_dt = datetime.fromisoformat(str(expires_at).replace("Z", "+00:00"))
        return exp_dt >= datetime.now(timezone.utc)
    except ValueError:
        return True


def ensure_report_share_link(
    supabase,
    reports_table: str,
    report_id: str,
    *,
    expires_days: int = _DEFAULT_SHARE_EXPIRY_DAYS,
) -> Optional[str]:
    """Enable or refresh a public share token for notifications."""
    try:
        resp = (
            supabase.table(reports_table)
            .select("share_token,share_enabled,share_expires_at")
            .eq("id", report_id)
            .limit(1)
            .execute()
        )
        rows = getattr(resp, "data", None) or []
        if rows:
            row = rows[0]
            token = row.get("share_token")
            if row.get("share_enabled") and token and _share_link_still_valid(
                row.get("share_expires_at")
            ):
                return str(token)

        share_token = str(uuid.uuid4())
        expires_at = (
            datetime.now(timezone.utc) + timedelta(days=expires_days)
        ).isoformat()
        supabase.table(reports_table).update(
            {
                "share_token": share_token,
                "share_enabled": True,
                "share_expires_at": expires_at,
            }
        ).eq("id", report_id).execute()
        return share_token
    except Exception:
        log.exception("failed to ensure share link for report %s", report_id)
        return None


def resolve_user_display_name(supabase, user_id: str) -> str:
    try:
        res = supabase.auth.admin.get_user_by_id(user_id)
        user = getattr(res, "user", None)
        if user is None and isinstance(res, dict):
            user = res.get("user")
        if user is None:
            return "API Sentinel user"

        metadata = getattr(user, "user_metadata", None) or {}
        if not isinstance(metadata, dict) and hasattr(user, "model_dump"):
            metadata = user.model_dump().get("user_metadata") or {}
        if not isinstance(metadata, dict):
            metadata = {}

        full_name = metadata.get("full_name")
        if isinstance(full_name, str) and full_name.strip():
            return full_name.strip()

        email = getattr(user, "email", None)
        if isinstance(email, str) and email.strip():
            return email.split("@")[0]

        return "API Sentinel user"
    except Exception:
        log.exception("failed to resolve display name for user %s", user_id)
        return "API Sentinel user"


def load_user_notification_settings(supabase, user_id: str) -> Optional[Dict[str, Any]]:
    if not user_id:
        return None
    try:
        resp = (
            supabase.table("user_notification_settings")
            .select("*")
            .eq("user_id", user_id)
            .limit(1)
            .execute()
        )
        rows = getattr(resp, "data", None) or []
        return rows[0] if rows else None
    except Exception:
        log.exception("failed to load notification settings")
        return None


def notify_scan_complete(
    *,
    supabase,
    user_id: Optional[str],
    report: Dict[str, Any],
    gate_failed: bool = False,
    gate_reasons: Optional[list] = None,
    reports_table: str = "reports",
) -> None:
    if not user_id:
        return

    settings = load_user_notification_settings(supabase, user_id)
    if not settings:
        return

    summary = report.get("summary") or {}
    report_id = report.get("id")
    vulns = summary.get("vulnerabilities_total", 0)
    target = summary.get("target_base_url") or "unknown target"
    scan_inconclusive = bool(summary.get("scan_inconclusive"))

    if gate_failed and not settings.get("notify_on_gate_failure", True):
        return
    if not gate_failed and not settings.get("notify_on_scan_complete", True):
        return

    run_by = resolve_user_display_name(supabase, user_id)
    share_token = ensure_report_share_link(supabase, reports_table, str(report_id))
    share_url = _public_share_url(share_token) if share_token else None

    if scan_inconclusive and not gate_failed:
        title = "API Sentinel: Scan inconclusive — target unreachable"
    elif gate_failed:
        title = f"API Sentinel: CI gate failed ({vulns} issues)"
    else:
        title = f"API Sentinel: Scan complete ({vulns} issues)"

    event = "ci_gate_failed" if gate_failed else "scan_complete"
    payload: Dict[str, Any] = {
        "event": event,
        "report_id": report_id,
        "target_base_url": target,
        "vulnerabilities_total": vulns,
        "severity_counts": summary.get("severity_counts") or {},
        "gate_reasons": gate_reasons or [],
        "run_by": run_by,
        "scan_inconclusive": scan_inconclusive,
    }
    if share_url:
        payload["share_url"] = share_url

    webhook_url = (settings.get("webhook_url") or "").strip()
    if webhook_url:
        _post_json(webhook_url, payload)

    slack_url = (settings.get("slack_webhook_url") or "").strip()
    if slack_url:
        lines = [
            f"*{title}*",
            f"Run by: *{run_by}*",
            f"Target: `{target}`",
            f"Vulnerabilities: {vulns}",
        ]
        if scan_inconclusive:
            lines.append(
                "_All test requests failed to connect — start the target API and re-scan._"
            )
        if gate_reasons:
            lines.append(f"Reasons: {', '.join(gate_reasons)}")
        if share_url:
            lines.append(f"<{share_url}|View full report> _(no login required)_")
        else:
            lines.append(f"Report ID: `{report_id}`")
        _post_slack(slack_url, "\n".join(lines))

    email = (settings.get("notify_email") or "").strip()
    if email:
        email_body = dict(payload)
        if share_url:
            email_body["share_url"] = share_url
        _send_email(email, title, json.dumps(email_body, indent=2))
