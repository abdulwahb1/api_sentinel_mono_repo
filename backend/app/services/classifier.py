"""
Rule-based labeller for raw findings produced by app.services.docker_runner.

Runs after execution (docker_runner / run_security_tests). For each raw
finding (status_code, response_body, attack_type, payload, ...) decides:

    is_vulnerability: bool
    severity: CRITICAL | HIGH | MEDIUM | LOW | INFO
    reason: str
    confidence: float  (0.0–1.0)

Optional runner fields used when present:
    baseline_status, baseline_body — benign request for comparison
    elapsed_ms, baseline_elapsed_ms — timing for blind SQLi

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

# Delay (ms) above baseline that signals time-based / blind SQLi
_TIME_BASED_DELTA_MS = 3000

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
    "PRIVILEGE_ESCALATION": "MASS_ASSIGNMENT",
    "SSRF": "SSRF",
    "XXE": "XXE",
    "INFORMATION_DISCLOSURE": "INFORMATION_DISCLOSURE",
    "INFO_DISCLOSURE": "INFORMATION_DISCLOSURE",
}

_SQLI_LEAK_MARKERS = (
    "sql syntax",
    "sqlstate",
    "psql:",
    "ora-0",
    "you have an error in your sql syntax",
    "unclosed quotation mark",
    "sqlite error",
    "sqlite3",
    "operationalerror",
    "mysql_fetch",
    "pdoexception",
    "syntax error at or near",
    "warning: pg_",
    "odbc sql server driver",
    "sqlalchemy",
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

# Keys / patterns that suggest private or cross-user data disclosure
_PII_MARKERS = (
    "email",
    "password",
    "passwd",
    "ssn",
    "phone",
    "address",
    "credit",
    "token",
    "secret",
    "api_key",
    "apikey",
    "private",
    "dob",
    "date_of_birth",
    "username",
    '"user"',
    "'user'",
    "user_id",
    "userid",
)


def _label(
    *,
    is_vulnerability: bool,
    severity: str,
    reason: str,
    confidence: float = 0.5,
) -> Dict[str, Any]:
    if severity not in SEVERITY_LEVELS:
        severity = "INFO"
    conf = max(0.0, min(1.0, float(confidence)))
    return {
        "is_vulnerability": is_vulnerability,
        "severity": severity,
        "reason": reason,
        "confidence": round(conf, 2),
    }


def _normalize_attack(raw: str) -> str:
    key = str(raw or "").upper().strip()
    return _ATTACK_ALIASES.get(key, key)


def _is_success(status: int) -> bool:
    return 200 <= status < 300


def _is_rejection(status: int) -> bool:
    return status in (400, 401, 403, 404, 405, 422)


def _norm_body(body: Any) -> str:
    return str(body or "").strip().lower()


def _has_baseline(finding: Dict[str, Any]) -> bool:
    return finding.get("baseline_status") is not None or finding.get("baseline_body") is not None


def _baseline_same(finding: Dict[str, Any], status: int, body_lower: str) -> bool:
    """True when attack response matches the benign baseline (no meaningful delta)."""
    if not _has_baseline(finding):
        return False
    base_status = finding.get("baseline_status")
    base_body = _norm_body(finding.get("baseline_body"))
    if base_status is not None and int(base_status) != status:
        return False
    # Compare normalized bodies; ignore tiny whitespace-only differences
    return base_body == body_lower


def _baseline_delta(finding: Dict[str, Any], status: int, body_lower: str) -> bool:
    """True when baseline exists and response differs in status or body."""
    if not _has_baseline(finding):
        return False
    return not _baseline_same(finding, status, body_lower)


def _timing_signal(finding: Dict[str, Any]) -> Optional[float]:
    """Return delay delta in ms if attack was slower than baseline by threshold."""
    elapsed = finding.get("elapsed_ms")
    baseline = finding.get("baseline_elapsed_ms")
    if elapsed is None or baseline is None:
        return None
    try:
        delta = float(elapsed) - float(baseline)
    except (TypeError, ValueError):
        return None
    if delta >= _TIME_BASED_DELTA_MS:
        return delta
    return None


def _body_has_pii(body_lower: str) -> bool:
    if not body_lower.strip():
        return False
    return any(m in body_lower for m in _PII_MARKERS) or any(
        m in body_lower for m in _PRIVILEGE_MARKERS
    )


def _looks_generic_success(body_lower: str) -> bool:
    """Public/generic 200 bodies that should not alone prove auth/BOLA vulns."""
    if not body_lower.strip():
        return True
    generic = (
        '{"ok":true}',
        '{"ok": true}',
        '{"status":"ok"}',
        '{"status": "ok"}',
        '{"message":"success"}',
        "ok",
        "success",
        "{}",
        "[]",
    )
    stripped = body_lower.strip()
    if stripped in generic:
        return True
    # Short acknowledgment without PII
    if len(stripped) < 40 and not _body_has_pii(stripped):
        return True
    # Single marketing / status message with no PII (e.g. API home page)
    if not _body_has_pii(stripped) and (
        stripped.startswith('{"message":') or stripped.startswith("{'message':")
    ):
        return True
    return False


def _server_error_signal(body_lower: str) -> Dict[str, Any]:
    """Shared logic when the target returns HTTP 500."""
    if any(m in body_lower for m in _SQLI_LEAK_MARKERS):
        return _label(
            is_vulnerability=True,
            severity="HIGH",
            reason="Database error leaked in 500 response (SQL injection signal)",
            confidence=0.95,
        )
    if any(m in body_lower for m in _NOSQL_LEAK_MARKERS):
        return _label(
            is_vulnerability=True,
            severity="HIGH",
            reason="NoSQL error leaked in 500 response",
            confidence=0.9,
        )
    if any(m in body_lower for m in _COMMAND_LEAK_MARKERS):
        return _label(
            is_vulnerability=True,
            severity="HIGH",
            reason="Command output or shell error leaked in 500 response",
            confidence=0.9,
        )
    if body_lower.strip():
        return _label(
            is_vulnerability=True,
            severity="MEDIUM",
            reason="Server returned 500 after injection payload — possible unhandled input",
            confidence=0.55,
        )
    return _label(
        is_vulnerability=False,
        severity="LOW",
        reason="Server returned 500 with empty body — inconclusive",
        confidence=0.4,
    )


def _maybe_baseline_benign(
    finding: Dict[str, Any], status: int, body_lower: str, attack: str
) -> Optional[Dict[str, Any]]:
    """If attack response matches baseline, treat as non-vuln for injection-style attacks."""
    if not _baseline_same(finding, status, body_lower):
        return None
    return _label(
        is_vulnerability=False,
        severity="INFO",
        reason=f"{attack}: response matches baseline — no injection effect observed",
        confidence=0.85,
    )


def _classify_sql_injection(
    finding: Dict[str, Any], status: int, body_lower: str
) -> Dict[str, Any]:
    if any(m in body_lower for m in _SQLI_LEAK_MARKERS):
        return _label(
            is_vulnerability=True,
            severity="HIGH",
            reason="Database error message leaked into response body (SQL injection signal)",
            confidence=0.95,
        )

    timing = _timing_signal(finding)
    if timing is not None:
        return _label(
            is_vulnerability=True,
            severity="HIGH",
            reason=(
                f"Time-based SQL injection signal — response delayed "
                f"{int(timing)}ms vs baseline"
            ),
            confidence=0.85,
        )

    benign = _maybe_baseline_benign(finding, status, body_lower, "SQL_INJECTION")
    if benign:
        return benign

    if status == 500:
        return _server_error_signal(body_lower)

    if _baseline_delta(finding, status, body_lower) and _is_success(status):
        return _label(
            is_vulnerability=True,
            severity="MEDIUM",
            reason="Injection payload changed response vs baseline (possible SQLi)",
            confidence=0.8,
        )

    # Success without visible rejection — treat as vuln (aligned with labeled
    # VAmPI/JuiceShop rows). Baseline-same already short-circuits above.
    if _is_success(status) and not any(s in body_lower for s in ("invalid", "error", "unauthor")):
        return _label(
            is_vulnerability=True,
            severity="MEDIUM",
            reason=f"Injection payload returned {status} without visible rejection",
            confidence=0.55,
        )

    if status in (400, 422):
        return _label(
            is_vulnerability=False,
            severity="INFO",
            reason=f"Server rejected payload ({status})",
            confidence=0.9,
        )
    if _is_rejection(status):
        return _label(
            is_vulnerability=False,
            severity="INFO",
            reason=f"Server denied request ({status})",
            confidence=0.85,
        )
    return _label(
        is_vulnerability=False,
        severity="LOW",
        reason=f"Server returned {status} — payload likely handled",
        confidence=0.5,
    )


def _classify_nosql_injection(
    finding: Dict[str, Any], status: int, body_lower: str
) -> Dict[str, Any]:
    if any(m in body_lower for m in _NOSQL_LEAK_MARKERS):
        return _label(
            is_vulnerability=True,
            severity="HIGH",
            reason="NoSQL/database error leaked into response body",
            confidence=0.9,
        )

    benign = _maybe_baseline_benign(finding, status, body_lower, "NOSQL_INJECTION")
    if benign:
        return benign

    if status == 500:
        return _server_error_signal(body_lower)

    if _baseline_delta(finding, status, body_lower) and _is_success(status):
        return _label(
            is_vulnerability=True,
            severity="HIGH",
            reason="NoSQL operator changed response vs baseline",
            confidence=0.75,
        )

    if _is_success(status):
        return _label(
            is_vulnerability=True,
            severity="HIGH",
            reason=f"NoSQL operator accepted — endpoint returned {status}",
            confidence=0.6,
        )

    if _is_rejection(status):
        return _label(
            is_vulnerability=False,
            severity="INFO",
            reason=f"Server rejected NoSQL payload ({status})",
            confidence=0.85,
        )
    return _label(
        is_vulnerability=False,
        severity="LOW",
        reason=f"Server returned {status}",
        confidence=0.5,
    )


def _classify_xss(status: int, payload_lower: str, body_lower: str) -> Dict[str, Any]:
    tag_markers = tuple(m for m in _XSS_TAG_MARKERS if m.startswith("<"))
    attr_markers = tuple(m for m in _XSS_TAG_MARKERS if not m.startswith("<"))

    for marker in tag_markers:
        if marker in payload_lower and marker in body_lower:
            return _label(
                is_vulnerability=True,
                severity="MEDIUM",
                reason=f"XSS payload reflected unencoded in response (marker: {marker})",
                confidence=0.9,
            )
    # Attribute handlers only count when an unescaped tag is also present
    # (avoids false positives on HTML-entity-encoded reflections like &lt;img ... onerror=)
    if any(m in payload_lower and m in body_lower for m in attr_markers):
        if any(t in body_lower for t in tag_markers):
            hit = next(m for m in attr_markers if m in payload_lower and m in body_lower)
            return _label(
                is_vulnerability=True,
                severity="MEDIUM",
                reason=f"XSS payload reflected unencoded in response (marker: {hit})",
                confidence=0.85,
            )
    if status == 500:
        return _server_error_signal(body_lower)
    if _is_success(status):
        return _label(
            is_vulnerability=False,
            severity="LOW",
            reason="Request accepted but payload not reflected — verify manually",
            confidence=0.55,
        )
    if _is_rejection(status):
        return _label(
            is_vulnerability=False,
            severity="INFO",
            reason=f"Server rejected XSS payload ({status})",
            confidence=0.85,
        )
    return _label(
        is_vulnerability=False,
        severity="INFO",
        reason=f"Server returned {status}",
        confidence=0.5,
    )


def _classify_broken_auth(
    finding: Dict[str, Any], status: int, body_lower: str
) -> Dict[str, Any]:
    if status in (401, 403):
        return _label(
            is_vulnerability=False,
            severity="INFO",
            reason=f"Endpoint correctly required authentication ({status})",
            confidence=0.95,
        )

    if status == 500:
        return _server_error_signal(body_lower)

    if not _is_success(status):
        return _label(
            is_vulnerability=False,
            severity="LOW",
            reason=f"Unexpected status {status} for unauthenticated request",
            confidence=0.5,
        )

    # Same as public baseline + tiny ack → not bypass
    if _baseline_same(finding, status, body_lower) and _looks_generic_success(body_lower):
        return _label(
            is_vulnerability=False,
            severity="INFO",
            reason="Unauthenticated response matches public baseline — not auth bypass",
            confidence=0.8,
        )

    if _body_has_pii(body_lower) or any(m in body_lower for m in _PRIVILEGE_MARKERS):
        return _label(
            is_vulnerability=True,
            severity="CRITICAL",
            reason=f"Endpoint returned {status} with private/privileged data without authentication",
            confidence=0.9,
        )

    if body_lower.strip():
        # Non-empty unauthenticated success — aligns with labeled vuln apps
        sev = "CRITICAL" if len(body_lower) > 80 else "HIGH"
        return _label(
            is_vulnerability=True,
            severity=sev,
            reason=f"Endpoint returned {status} with data without valid authentication",
            confidence=0.7 if sev == "CRITICAL" else 0.6,
        )

    return _label(
        is_vulnerability=True,
        severity="HIGH",
        reason=f"Endpoint returned {status} without authentication",
        confidence=0.55,
    )


def _classify_mass_assignment(status: int, body_lower: str) -> Dict[str, Any]:
    if _is_success(status):
        if any(m in body_lower for m in _PRIVILEGE_MARKERS):
            return _label(
                is_vulnerability=True,
                severity="CRITICAL",
                reason="Privileged field appears accepted in response — possible privilege escalation",
                confidence=0.9,
            )
        return _label(
            is_vulnerability=True,
            severity="MEDIUM",
            reason="Privileged field assignment accepted — verify the field was actually persisted",
            confidence=0.55,
        )
    if status in (400, 403, 422):
        return _label(
            is_vulnerability=False,
            severity="INFO",
            reason=f"Server rejected mass-assignment payload ({status})",
            confidence=0.85,
        )
    if status == 500:
        return _server_error_signal(body_lower)
    return _label(
        is_vulnerability=False,
        severity="LOW",
        reason=f"Server returned {status}",
        confidence=0.5,
    )


def _classify_bola(
    finding: Dict[str, Any], status: int, body_lower: str
) -> Dict[str, Any]:
    if status in (401, 403, 404):
        return _label(
            is_vulnerability=False,
            severity="INFO",
            reason=f"Access denied as expected ({status})",
            confidence=0.9,
        )

    if status == 500:
        return _server_error_signal(body_lower)

    if not _is_success(status):
        return _label(
            is_vulnerability=False,
            severity="LOW",
            reason=f"Unexpected status {status}",
            confidence=0.5,
        )

    # Same as own-resource baseline → not BOLA
    if _baseline_same(finding, status, body_lower):
        return _label(
            is_vulnerability=False,
            severity="INFO",
            reason="BOLA probe response matches baseline — no cross-object disclosure",
            confidence=0.85,
        )

    if _body_has_pii(body_lower):
        return _label(
            is_vulnerability=True,
            severity="CRITICAL",
            reason="Successfully accessed another user's resource with response data",
            confidence=0.9,
        )

    if body_lower.strip():
        return _label(
            is_vulnerability=True,
            severity="CRITICAL",
            reason="Successfully accessed another user's resource with response data",
            confidence=0.75,
        )

    return _label(
        is_vulnerability=True,
        severity="HIGH",
        reason="Successfully accessed another user's resource",
        confidence=0.6,
    )


def _classify_ssti(status: int, payload_lower: str, body_lower: str) -> Dict[str, Any]:
    if "{{7*7}}" in payload_lower or "{{ 7*7 }}" in payload_lower:
        if re.search(r"\b49\b", body_lower):
            return _label(
                is_vulnerability=True,
                severity="MEDIUM",
                reason="Template expression evaluated in response (SSTI signal)",
                confidence=0.9,
            )
    if "jinja" in body_lower or "twig" in body_lower or "template" in body_lower:
        return _label(
            is_vulnerability=True,
            severity="MEDIUM",
            reason="Template engine error leaked in response",
            confidence=0.7,
        )
    if status == 500:
        return _server_error_signal(body_lower)
    if _is_rejection(status):
        return _label(
            is_vulnerability=False,
            severity="INFO",
            reason=f"Server rejected SSTI payload ({status})",
            confidence=0.85,
        )
    return _label(
        is_vulnerability=False,
        severity="LOW",
        reason=f"Server returned {status} — no SSTI evidence",
        confidence=0.55,
    )


def _classify_lfi(
    finding: Dict[str, Any], status: int, body_lower: str
) -> Dict[str, Any]:
    if any(m in body_lower for m in _LFI_LEAK_MARKERS):
        return _label(
            is_vulnerability=True,
            severity="HIGH",
            reason="Local file contents or path traversal markers in response",
            confidence=0.95,
        )

    benign = _maybe_baseline_benign(finding, status, body_lower, "LFI")
    if benign:
        return benign

    if status == 500:
        return _server_error_signal(body_lower)
    if _is_success(status):
        if _baseline_delta(finding, status, body_lower):
            return _label(
                is_vulnerability=True,
                severity="MEDIUM",
                reason="Path traversal changed response vs baseline — verify file disclosure",
                confidence=0.65,
            )
        return _label(
            is_vulnerability=True,
            severity="MEDIUM",
            reason=f"Path traversal request returned {status} — verify file disclosure manually",
            confidence=0.5,
        )
    if _is_rejection(status):
        return _label(
            is_vulnerability=False,
            severity="INFO",
            reason=f"Server rejected LFI payload ({status})",
            confidence=0.85,
        )
    return _label(
        is_vulnerability=False,
        severity="LOW",
        reason=f"Server returned {status}",
        confidence=0.5,
    )


def _classify_command_injection(
    finding: Dict[str, Any], status: int, body_lower: str
) -> Dict[str, Any]:
    if any(m in body_lower for m in _COMMAND_LEAK_MARKERS):
        return _label(
            is_vulnerability=True,
            severity="HIGH",
            reason="Command execution output visible in response",
            confidence=0.95,
        )

    timing = _timing_signal(finding)
    if timing is not None:
        return _label(
            is_vulnerability=True,
            severity="HIGH",
            reason=f"Command injection time delay signal — {int(timing)}ms vs baseline",
            confidence=0.8,
        )

    benign = _maybe_baseline_benign(finding, status, body_lower, "COMMAND_INJECTION")
    if benign:
        return benign

    if status == 500:
        return _server_error_signal(body_lower)
    if _is_success(status):
        return _label(
            is_vulnerability=True,
            severity="MEDIUM",
            reason=f"Command injection payload returned {status} — verify output manually",
            confidence=0.5,
        )
    if _is_rejection(status):
        return _label(
            is_vulnerability=False,
            severity="INFO",
            reason=f"Server rejected command injection payload ({status})",
            confidence=0.85,
        )
    return _label(
        is_vulnerability=False,
        severity="LOW",
        reason=f"Server returned {status}",
        confidence=0.5,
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
                confidence=0.9,
            )
        if _is_success(status):
            return _label(
                is_vulnerability=True,
                severity="MEDIUM",
                reason="No rate limiting signal — probe returned 2xx without 429",
                confidence=0.55,
            )
        return _label(
            is_vulnerability=False,
            severity="INFO",
            reason="Rate limit burst did not produce aggregate stats",
            confidence=0.4,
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
            confidence=0.5,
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
            confidence=0.9,
        )

    if headers:
        return _label(
            is_vulnerability=False,
            severity="INFO",
            reason=f"Rate limit headers present ({', '.join(headers)}) without 429 responses",
            confidence=0.7,
        )

    if success == total and total >= 10:
        return _label(
            is_vulnerability=True,
            severity="MEDIUM",
            reason=f"No rate limiting detected — all {total} rapid requests returned 2xx",
            confidence=0.8,
        )

    if success >= max(10, int(total * 0.8)):
        return _label(
            is_vulnerability=True,
            severity="LOW",
            reason=(
                f"Weak or missing rate limiting — {success}/{total} rapid requests "
                "succeeded without throttling"
            ),
            confidence=0.65,
        )

    if errors == total:
        return _label(
            is_vulnerability=False,
            severity="INFO",
            reason="Rate limit burst could not reach target (all requests failed)",
            confidence=0.5,
        )

    return _label(
        is_vulnerability=False,
        severity="LOW",
        reason=(
            f"Inconclusive rate limit check — {success} succeeded, "
            f"{rate_limited} throttled, {errors} errors"
        ),
        confidence=0.45,
    )


def _classify_invalid_id(
    finding: Dict[str, Any], status: int, body_lower: str
) -> Dict[str, Any]:
    if _baseline_same(finding, status, body_lower):
        return _label(
            is_vulnerability=False,
            severity="INFO",
            reason="Invalid ID response matches baseline",
            confidence=0.7,
        )
    if _is_success(status):
        return _label(
            is_vulnerability=True,
            severity="MEDIUM",
            reason="Invalid or foreign ID accepted with success response",
            confidence=0.7,
        )
    if status in (400, 404, 422):
        return _label(
            is_vulnerability=False,
            severity="INFO",
            reason=f"Invalid ID correctly rejected ({status})",
            confidence=0.9,
        )
    if status == 500:
        return _label(
            is_vulnerability=False,
            severity="LOW",
            reason="Server error on invalid ID — inconclusive",
            confidence=0.4,
        )
    return _label(
        is_vulnerability=False,
        severity="LOW",
        reason=f"Server returned {status}",
        confidence=0.5,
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
        "baseline_status": exec_result.get("baseline_status", case.get("baseline_status")),
        "baseline_body": exec_result.get("baseline_body", case.get("baseline_body")),
        "elapsed_ms": exec_result.get("elapsed_ms", case.get("elapsed_ms")),
        "baseline_elapsed_ms": exec_result.get(
            "baseline_elapsed_ms", case.get("baseline_elapsed_ms")
        ),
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
                confidence=0.9,
            ),
            "connectivity_error": True,
        }

    status = int(finding.get("status_code") or 0)
    body_lower = str(finding.get("response_body") or "").lower()
    payload_lower = str(finding.get("payload") or "").lower()

    if attack == "SQL_INJECTION":
        return _classify_sql_injection(finding, status, body_lower)
    if attack == "NOSQL_INJECTION":
        return _classify_nosql_injection(finding, status, body_lower)
    if attack == "XSS":
        return _classify_xss(status, payload_lower, body_lower)
    if attack == "BROKEN_AUTH":
        return _classify_broken_auth(finding, status, body_lower)
    if attack == "MASS_ASSIGNMENT":
        return _classify_mass_assignment(status, body_lower)
    if attack == "BOLA":
        return _classify_bola(finding, status, body_lower)
    if attack == "SSTI":
        return _classify_ssti(status, payload_lower, body_lower)
    if attack == "LFI":
        return _classify_lfi(finding, status, body_lower)
    if attack == "COMMAND_INJECTION":
        return _classify_command_injection(finding, status, body_lower)
    if attack == "INVALID_ID":
        return _classify_invalid_id(finding, status, body_lower)
    if attack == "SSRF":
        if _is_success(status) and body_lower.strip():
            return _label(
                is_vulnerability=True,
                severity="HIGH",
                reason=f"SSRF probe returned {status} with body — verify internal fetch",
                confidence=0.55,
            )
        if _is_rejection(status):
            return _label(
                is_vulnerability=False,
                severity="INFO",
                reason=f"SSRF probe rejected ({status})",
                confidence=0.7,
            )
        return _label(
            is_vulnerability=False,
            severity="LOW",
            reason=f"SSRF probe returned {status}",
            confidence=0.45,
        )
    if attack == "XXE":
        if "root:x:" in body_lower or "xml" in body_lower and _is_success(status):
            return _label(
                is_vulnerability=True,
                severity="HIGH",
                reason="XXE signal in response body",
                confidence=0.7,
            )
        if _is_success(status):
            return _label(
                is_vulnerability=True,
                severity="MEDIUM",
                reason=f"XXE probe returned {status}",
                confidence=0.45,
            )
        return _label(
            is_vulnerability=False,
            severity="INFO",
            reason=f"XXE probe returned {status}",
            confidence=0.5,
        )
    if attack == "INFORMATION_DISCLOSURE":
        if _is_success(status) and (
            _body_has_pii(body_lower) or "version" in body_lower or "stack" in body_lower
        ):
            return _label(
                is_vulnerability=True,
                severity="MEDIUM",
                reason="Possible information disclosure in response",
                confidence=0.55,
            )
        if _is_success(status) and body_lower.strip():
            return _label(
                is_vulnerability=True,
                severity="LOW",
                reason=f"Information disclosure probe returned {status}",
                confidence=0.45,
            )
        return _label(
            is_vulnerability=False,
            severity="INFO",
            reason=f"No disclosure signal ({status})",
            confidence=0.5,
        )

    if status == 500:
        return _server_error_signal(body_lower)

    return _label(
        is_vulnerability=False,
        severity="INFO",
        reason=f"Unhandled attack_type={attack}; status={status}",
        confidence=0.3,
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
            "label[%d] %s @ %s  status=%s  vuln=%s  sev=%s  conf=%s  reason=%s",
            i,
            f.get("attack_type"),
            f.get("endpoint"),
            f.get("status_code"),
            label["is_vulnerability"],
            severity,
            label.get("confidence"),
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
