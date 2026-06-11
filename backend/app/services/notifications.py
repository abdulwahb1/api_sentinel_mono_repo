"""Outbound notifications: webhooks, Slack, email (when SMTP configured)."""
from __future__ import annotations

import json
import logging
import os
import smtplib
from email.mime.text import MIMEText
from typing import Any, Dict, Optional

import httpx

log = logging.getLogger("app.notifications")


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

    if gate_failed and not settings.get("notify_on_gate_failure", True):
        return
    if not gate_failed and not settings.get("notify_on_scan_complete", True):
        return

    event = "ci_gate_failed" if gate_failed else "scan_complete"
    title = (
        f"API Sentinel: CI gate failed ({vulns} issues)"
        if gate_failed
        else f"API Sentinel: Scan complete ({vulns} issues)"
    )
    payload = {
        "event": event,
        "report_id": report_id,
        "target_base_url": target,
        "vulnerabilities_total": vulns,
        "severity_counts": summary.get("severity_counts") or {},
        "gate_reasons": gate_reasons or [],
    }

    webhook_url = (settings.get("webhook_url") or "").strip()
    if webhook_url:
        _post_json(webhook_url, payload)

    slack_url = (settings.get("slack_webhook_url") or "").strip()
    if slack_url:
        lines = [
            f"*{title}*",
            f"Target: `{target}`",
            f"Report: `{report_id}`",
            f"Vulnerabilities: {vulns}",
        ]
        if gate_reasons:
            lines.append(f"Reasons: {', '.join(gate_reasons)}")
        _post_slack(slack_url, "\n".join(lines))

    email = (settings.get("notify_email") or "").strip()
    if email:
        _send_email(
            email,
            title,
            json.dumps(payload, indent=2),
        )
