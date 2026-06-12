"""
Rule-based labeller for raw findings produced by app.services.docker_runner.

Runs after execution (docker_runner / run_security_tests). For each raw
finding (status_code, response_body, attack_type, payload, ...) decides:

    is_vulnerability: bool
    severity: CRITICAL | HIGH | MEDIUM | LOW | INFO
    reason: str

Severity guidance (project-idea.md):
    CRITICAL — auth bypass with data, BOLA exposing private data
    HIGH     — SQLi/NoSQLi/command-injection confirmed in body
    MEDIUM   — XSS reflected, SSTI executed, server error under injection
    LOW/INFO — rejected input, inconclusive, or target unreachable

These are conservative heuristics; review CRITICAL/HIGH findings manually.
"""
from __future__ import annotations

import logging
import re
from typing import Any, Dict, List, Optional

from app.services.owasp_mapping import enrich_finding


log = logging.getLogger("app.classifier")

SEVERITY_LEVELS = ("CRITICAL", "HIGH", "MEDIUM", "LOW", "INFO")

_ATTACK_ALIASES = {
    "SQLI": "SQL_INJECTION",
    "SQL_INJECTION": "SQL_INJECTION",
    "NOSQLI": "NOSQL_INJECTION",
    "NOSQL_INJECTION": "NOSQL_INJECTION",
    "XSS": "XSS",
    "BROKEN_AUTH": "BROKEN_AUTH",
    "BROKEN_AUTHENTICATION": "BROKEN_AUTH",
    "MASS_ASSIGNMENT": "MASS_ASSIGNMENT",
    "BOLA": "BOLA",
    "IDOR": "BOLA",
    "SSTI": "SSTI",
    "LFI": "LFI",
    "COMMAND_INJECTION": "COMMAND_INJECTION",
    "CMD_INJECTION": "COMMAND_INJECTION",
    "INVALID_ID": "INVALID_ID",
    "RATE_LIMIT": "RATE_LIMITING",
    "RATE_LIMITING": "RATE_LIMITING",
    "THROTTLING": "RATE_LIMITING",
}

_SQLI_LEAK_MARKERS = (
    "sql syntax",
    "sqlstate",
    "psql:",
    "ora-0",
    "you have an error in your sql syntax",
    "unclosed quotation mark",
    "sqlite error",
    "mysql_fetch",
    "pdoexception",
    "syntax error at or near",
    "warning: pg_",
    "odbc sql server driver",
)

_NOSQL_LEAK_MARKERS = (
    "mongoerror",
    "mongodb",
    "bson",
    "$where",
    "unknown operator",
    "cannot use $",
)

_COMMAND_LEAK_MARKERS = (
    "uid=",
    "gid=",
    "root:",
    "/bin/",
    "command not found",
    "sh:",
    "bash:",
    "powershell",
)

_LFI_LEAK_MARKERS = (
    "root:x:",
    "/etc/passwd",
    "[extensions]",
    "boot.ini",
    "permission denied",
)

_XSS_TAG_MARKERS = (
    "<script",
    "<svg",
    "<img",
    "<iframe",
    "<body",
    "onerror=",
    "onfocus=",
    "onload=",
    "javascript:",
)

_PRIVILEGE_MARKERS = (
    '"role":"admin"',
    "'role':'admin'",
    '"isadmin":true',
    '"is_admin":true',
    '"admin":true',
)


def _label(
    *,
    is_vulnerability: bool,
    severity: str,
    reason: str,
) -> Dict[str, Any]:
    if severity not in SEVERITY_LEVELS:
        severity = "INFO"
    return {
        "is_vulnerability": is_vulnerability,
        "severity": severity,
        "reason": reason,
    }


def _normalize_attack(raw: str) -> str:
    key = str(raw or "").upper().strip()
    return _ATTACK_ALIASES.get(key, key)


def _is_success(status: int) -> bool:
    return 200 <= status < 300


def _is_rejection(status: int) -> bool:
    return status in (400, 401, 403, 404, 405, 422)


def _server_error_signal(body_lower: str) -> Optional[Dict[str, Any]]:
    """Shared logic when the target returns HTTP 500."""
    if any(m in body_lower for m in _SQLI_LEAK_MARKERS):
        return _label(
            is_vulnerability=True,
            severity="HIGH",
            reason="Database error leaked in 500 response (SQL injection signal)",
        )
    if any(m in body_lower for m in _NOSQL_LEAK_MARKERS):
        return _label(
            is_vulnerability=True,
            severity="HIGH",
            reason="NoSQL error leaked in 500 response",
        )
    if any(m in body_lower for m in _COMMAND_LEAK_MARKERS):
        return _label(
            is_vulnerability=True,
            severity="HIGH",
            reason="Command output or shell error leaked in 500 response",
        )
    if body_lower.strip():
        return _label(
            is_vulnerability=True,
            severity="MEDIUM",
            reason="Server returned 500 after injection payload — possible unhandled input",
        )
    return _label(
        is_vulnerability=False,
        severity="LOW",
        reason="Server returned 500 with empty body — inconclusive",
    )


def _classify_sql_injection(status: int, body_lower: str) -> Dict[str, Any]:
    if any(m in body_lower for m in _SQLI_LEAK_MARKERS):
        return _label(
            is_vulnerability=True,
            severity="HIGH",
            reason="Database error message leaked into response body (SQL injection signal)",
        )
    if status == 500:
        return _server_error_signal(body_lower)
    if _is_success(status) and not any(s in body_lower for s in ("invalid", "error", "unauthor")):
        return _label(
            is_vulnerability=True,
            severity="MEDIUM",
            reason=f"Injection payload returned {status} without visible rejection",
        )
    if status in (400, 422):
        return _label(
            is_vulnerability=False,
            severity="INFO",
            reason=f"Server rejected payload ({status})",
        )
    if _is_rejection(status):
        return _label(
            is_vulnerability=False,
            severity="INFO",
            reason=f"Server denied request ({status})",
        )
    return _label(
        is_vulnerability=False,
        severity="LOW",
        reason=f"Server returned {status} — payload likely handled",
    )


def _classify_nosql_injection(status: int, body_lower: str) -> Dict[str, Any]:
    if any(m in body_lower for m in _NOSQL_LEAK_MARKERS):
        return _label(
            is_vulnerability=True,
            severity="HIGH",
            reason="NoSQL/database error leaked into response body",
        )
    if status == 500:
        return _server_error_signal(body_lower)
    if _is_success(status):
        return _label(
            is_vulnerability=True,
            severity="HIGH",
            reason=f"NoSQL operator accepted — endpoint returned {status}",
        )
    if _is_rejection(status):
        return _label(
            is_vulnerability=False,
            severity="INFO",
            reason=f"Server rejected NoSQL payload ({status})",
        )
    return _label(
        is_vulnerability=False,
        severity="LOW",
        reason=f"Server returned {status}",
    )


def _classify_xss(status: int, payload_lower: str, body_lower: str) -> Dict[str, Any]:
    for marker in _XSS_TAG_MARKERS:
        if marker in payload_lower and marker in body_lower:
            return _label(
                is_vulnerability=True,
                severity="MEDIUM",
                reason=f"XSS payload reflected unencoded in response (marker: {marker})",
            )
    if status == 500:
        return _server_error_signal(body_lower)
    if _is_success(status):
        return _label(
            is_vulnerability=False,
            severity="LOW",
            reason="Request accepted but payload not reflected — verify manually",
        )
    if _is_rejection(status):
        return _label(
            is_vulnerability=False,
            severity="INFO",
            reason=f"Server rejected XSS payload ({status})",
        )
    return _label(
        is_vulnerability=False,
        severity="INFO",
        reason=f"Server returned {status}",
    )


def _classify_broken_auth(status: int, body_lower: str) -> Dict[str, Any]:
    if _is_success(status):
        if body_lower.strip():
            return _label(
                is_vulnerability=True,
                severity="CRITICAL",
                reason=f"Endpoint returned {status} with data without valid authentication",
            )
        return _label(
            is_vulnerability=True,
            severity="HIGH",
            reason=f"Endpoint returned {status} without authentication",
        )
    if status in (401, 403):
        return _label(
            is_vulnerability=False,
            severity="INFO",
            reason=f"Endpoint correctly required authentication ({status})",
        )
    if status == 500:
        return _server_error_signal(body_lower)
    return _label(
        is_vulnerability=False,
        severity="LOW",
        reason=f"Unexpected status {status} for unauthenticated request",
    )


def _classify_mass_assignment(status: int, body_lower: str) -> Dict[str, Any]:
    if _is_success(status):
        if any(m in body_lower for m in _PRIVILEGE_MARKERS):
            return _label(
                is_vulnerability=True,
                severity="CRITICAL",
                reason="Privileged field appears accepted in response — possible privilege escalation",
            )
        return _label(
            is_vulnerability=True,
            severity="MEDIUM",
            reason="Privileged field assignment accepted — verify the field was actually persisted",
        )
    if status in (400, 403, 422):
        return _label(
            is_vulnerability=False,
            severity="INFO",
            reason=f"Server rejected mass-assignment payload ({status})",
        )
    if status == 500:
        return _server_error_signal(body_lower)
    return _label(
        is_vulnerability=False,
        severity="LOW",
        reason=f"Server returned {status}",
    )


def _classify_bola(status: int, body_lower: str) -> Dict[str, Any]:
    if _is_success(status):
        if body_lower.strip():
            return _label(
                is_vulnerability=True,
                severity="CRITICAL",
                reason="Successfully accessed another user's resource with response data",
            )
        return _label(
            is_vulnerability=True,
            severity="HIGH",
            reason="Successfully accessed another user's resource",
        )
    if status in (401, 403, 404):
        return _label(
            is_vulnerability=False,
            severity="INFO",
            reason=f"Access denied as expected ({status})",
        )
    if status == 500:
        return _server_error_signal(body_lower)
    return _label(
        is_vulnerability=False,
        severity="LOW",
        reason=f"Unexpected status {status}",
    )


def _classify_ssti(status: int, payload_lower: str, body_lower: str) -> Dict[str, Any]:
    # Common probe: {{7*7}} -> 49 in body
    if "{{7*7}}" in payload_lower or "{{ 7*7 }}" in payload_lower:
        if re.search(r"\b49\b", body_lower):
            return _label(
                is_vulnerability=True,
                severity="MEDIUM",
                reason="Template expression evaluated in response (SSTI signal)",
            )
    if "jinja" in body_lower or "twig" in body_lower or "template" in body_lower:
        return _label(
            is_vulnerability=True,
            severity="MEDIUM",
            reason="Template engine error leaked in response",
        )
    if status == 500:
        return _server_error_signal(body_lower)
    if _is_rejection(status):
        return _label(
            is_vulnerability=False,
            severity="INFO",
            reason=f"Server rejected SSTI payload ({status})",
        )
    return _label(
        is_vulnerability=False,
        severity="LOW",
        reason=f"Server returned {status} — no SSTI evidence",
    )


def _classify_lfi(status: int, body_lower: str) -> Dict[str, Any]:
    if any(m in body_lower for m in _LFI_LEAK_MARKERS):
        return _label(
            is_vulnerability=True,
            severity="HIGH",
            reason="Local file contents or path traversal markers in response",
        )
    if status == 500:
        return _server_error_signal(body_lower)
    if _is_success(status):
        return _label(
            is_vulnerability=True,
            severity="MEDIUM",
            reason=f"Path traversal request returned {status} — verify file disclosure manually",
        )
    if _is_rejection(status):
        return _label(
            is_vulnerability=False,
            severity="INFO",
            reason=f"Server rejected LFI payload ({status})",
        )
    return _label(
        is_vulnerability=False,
        severity="LOW",
        reason=f"Server returned {status}",
    )


def _classify_command_injection(status: int, body_lower: str) -> Dict[str, Any]:
    if any(m in body_lower for m in _COMMAND_LEAK_MARKERS):
        return _label(
            is_vulnerability=True,
            severity="HIGH",
            reason="Command execution output visible in response",
        )
    if status == 500:
        return _server_error_signal(body_lower)
    if _is_success(status):
        return _label(
            is_vulnerability=True,
            severity="MEDIUM",
            reason=f"Command injection payload returned {status} — verify output manually",
        )
    if _is_rejection(status):
        return _label(
            is_vulnerability=False,
            severity="INFO",
            reason=f"Server rejected command injection payload ({status})",
        )
    return _label(
        is_vulnerability=False,
        severity="LOW",
        reason=f"Server returned {status}",
    )


def _classify_rate_limiting(finding: Dict[str, Any]) -> Dict[str, Any]:
    stats = finding.get("burst_stats")
    if not isinstance(stats, dict):
        status = int(finding.get("status_code") or 0)
        if status == 429:
            return _label(
                is_vulnerability=False,
                severity="INFO",
                reason="Endpoint returned 429 — rate limiting appears active",
            )
        return _label(
            is_vulnerability=False,
            severity="INFO",
            reason="Rate limit burst did not produce aggregate stats",
        )

    total = int(stats.get("request_count") or 0)
    success = int(stats.get("success") or 0)
    rate_limited = int(stats.get("rate_limited") or 0)
    throttled_other = int(stats.get("throttled_other") or 0)
    errors = int(stats.get("errors") or 0)
    headers = stats.get("rate_limit_headers") or []
    first_at = stats.get("first_rate_limit_at")

    if total == 0:
        return _label(
            is_vulnerability=False,
            severity="INFO",
            reason="Rate limit burst did not run",
        )

    if rate_limited > 0 or throttled_other > 0:
        header_hint = f" Headers: {', '.join(headers)}." if headers else ""
        where = f" First throttle at request #{first_at}." if first_at else ""
        return _label(
            is_vulnerability=False,
            severity="INFO",
            reason=(
                f"Rate limiting active — {rate_limited + throttled_other}/{total} "
                f"requests throttled.{where}{header_hint}"
            ),
        )

    if headers:
        return _label(
            is_vulnerability=False,
            severity="INFO",
            reason=f"Rate limit headers present ({', '.join(headers)}) without 429 responses",
        )

    if success == total and total >= 10:
        return _label(
            is_vulnerability=True,
            severity="MEDIUM",
            reason=f"No rate limiting detected — all {total} rapid requests returned 2xx",
        )

    if success >= max(10, int(total * 0.8)):
        return _label(
            is_vulnerability=True,
            severity="LOW",
            reason=(
                f"Weak or missing rate limiting — {success}/{total} rapid requests "
                "succeeded without throttling"
            ),
        )

    if errors == total:
        return _label(
            is_vulnerability=False,
            severity="INFO",
            reason="Rate limit burst could not reach target (all requests failed)",
        )

    return _label(
        is_vulnerability=False,
        severity="LOW",
        reason=(
            f"Inconclusive rate limit check — {success} succeeded, "
            f"{rate_limited} throttled, {errors} errors"
        ),
    )


def _classify_invalid_id(status: int) -> Dict[str, Any]:
    if _is_success(status):
        return _label(
            is_vulnerability=True,
            severity="MEDIUM",
            reason="Invalid or foreign ID accepted with success response",
        )
    if status in (400, 404, 422):
        return _label(
            is_vulnerability=False,
            severity="INFO",
            reason=f"Invalid ID correctly rejected ({status})",
        )
    if status == 500:
        return _label(
            is_vulnerability=False,
            severity="LOW",
            reason="Server error on invalid ID — inconclusive",
        )
    return _label(
        is_vulnerability=False,
        severity="LOW",
        reason=f"Server returned {status}",
    )


def classify_result(case: Dict[str, Any], exec_result: Dict[str, Any]) -> Dict[str, Any]:
    """Label a single executed test case (used by integration examples)."""
    finding = {
        "attack_type": case.get("attack_type"),
        "injection_point": case.get("injection_point"),
        "payload": case.get("payload"),
        "status_code": exec_result.get("status_code"),
        "response_body": exec_result.get("response_body"),
        "error": exec_result.get("error"),
    }
    return _classify_one(finding)


def _classify_one(finding: Dict[str, Any]) -> Dict[str, Any]:
    attack = _normalize_attack(str(finding.get("attack_type") or ""))
    if attack == "RATE_LIMITING":
        return _classify_rate_limiting(finding)

    if finding.get("error") or not finding.get("status_code"):
        return {
            **_label(
                is_vulnerability=False,
                severity="INFO",
                reason=finding.get("error") or "No response from target",
            ),
            "connectivity_error": True,
        }

    status = int(finding.get("status_code") or 0)
    body_lower = str(finding.get("response_body") or "").lower()
    payload_lower = str(finding.get("payload") or "").lower()

    if attack == "SQL_INJECTION":
        return _classify_sql_injection(status, body_lower)
    if attack == "NOSQL_INJECTION":
        return _classify_nosql_injection(status, body_lower)
    if attack == "XSS":
        return _classify_xss(status, payload_lower, body_lower)
    if attack == "BROKEN_AUTH":
        return _classify_broken_auth(status, body_lower)
    if attack == "MASS_ASSIGNMENT":
        return _classify_mass_assignment(status, body_lower)
    if attack == "BOLA":
        return _classify_bola(status, body_lower)
    if attack == "SSTI":
        return _classify_ssti(status, payload_lower, body_lower)
    if attack == "LFI":
        return _classify_lfi(status, body_lower)
    if attack == "COMMAND_INJECTION":
        return _classify_command_injection(status, body_lower)
    if attack == "INVALID_ID":
        return _classify_invalid_id(status)

    if status == 500:
        return _server_error_signal(body_lower)

    return _label(
        is_vulnerability=False,
        severity="INFO",
        reason=f"Unhandled attack_type={attack}; status={status}",
    )


def classify_results(raw_results: Dict[str, Any]) -> Dict[str, Any]:
    """Take the raw runner output and attach is_vulnerability/severity/reason
    to each finding. Adds aggregate counts to meta."""
    findings_in: List[Dict[str, Any]] = list(raw_results.get("findings") or [])
    findings_out: List[Dict[str, Any]] = []
    severity_counts = {level: 0 for level in SEVERITY_LEVELS}
    vuln_total = 0

    log.info("classifying %d findings", len(findings_in))
    for i, f in enumerate(findings_in):
        label = _classify_one(f)
        if label["is_vulnerability"]:
            vuln_total += 1
        severity = label.get("severity", "INFO")
        severity_counts[severity] = severity_counts.get(severity, 0) + 1
        log.info(
            "label[%d] %s @ %s  status=%s  vuln=%s  sev=%s  reason=%s",
            i,
            f.get("attack_type"),
            f.get("endpoint"),
            f.get("status_code"),
            label["is_vulnerability"],
            severity,
            label["reason"],
        )
        findings_out.append(enrich_finding({**f, **label}))

    connection_errors = sum(1 for f in findings_out if f.get("connectivity_error"))
    successful_requests = sum(
        1
        for f in findings_in
        if not f.get("error") and int(f.get("status_code") or 0) > 0
    )
    total_cases = len(findings_out)
    target_reachable = successful_requests > 0
    scan_inconclusive = total_cases > 0 and connection_errors == total_cases

    log.info(
        "classification done: %d findings | vulns=%d | connection_errors=%d | severity_counts=%s",
        len(findings_out),
        vuln_total,
        connection_errors,
        severity_counts,
    )
    return {
        "status": "ok",
        "findings": findings_out,
        "meta": {
            **(raw_results.get("meta") or {}),
            "vulnerabilities_total": vuln_total,
            "severity_counts": severity_counts,
            "connection_errors": connection_errors,
            "successful_requests": successful_requests,
            "target_reachable": target_reachable,
            "scan_inconclusive": scan_inconclusive,
        },
    }
