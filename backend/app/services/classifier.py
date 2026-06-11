"""
Rule-based labeller for raw findings produced by app.services.docker_runner.

Per attack_type, decides whether the request/response pair is a likely
vulnerability and attaches a severity + human-readable reason. Output shape:

    {
        ...all fields from the raw finding...,
        "is_vulnerability": bool,
        "severity": "HIGH" | "MEDIUM" | "LOW" | "INFO",
        "reason": str,
    }

These are intentionally conservative heuristics; a security engineer should
review HIGH-severity findings manually before reporting them.
"""
from __future__ import annotations

import logging
from typing import Any, Dict, List


log = logging.getLogger("app.classifier")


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


def _classify_sql_injection(status: int, body_lower: str) -> Dict[str, Any]:
    if any(m in body_lower for m in _SQLI_LEAK_MARKERS):
        return {
            "is_vulnerability": True,
            "severity": "HIGH",
            "reason": "Database error message leaked into response body (SQL injection signal)",
        }
    if 200 <= status < 300 and not any(s in body_lower for s in ("invalid", "error", "unauthor")):
        return {
            "is_vulnerability": True,
            "severity": "MEDIUM",
            "reason": f"Injection payload returned {status} without visible rejection",
        }
    if status in (400, 422):
        return {
            "is_vulnerability": False,
            "severity": "INFO",
            "reason": f"Server rejected payload ({status})",
        }
    return {
        "is_vulnerability": False,
        "severity": "LOW",
        "reason": f"Server returned {status} — payload likely handled",
    }


def _classify_xss(status: int, payload_lower: str, body_lower: str) -> Dict[str, Any]:
    for marker in _XSS_TAG_MARKERS:
        if marker in payload_lower and marker in body_lower:
            return {
                "is_vulnerability": True,
                "severity": "HIGH",
                "reason": f"XSS payload reflected unencoded in response (marker: {marker})",
            }
    if 200 <= status < 300:
        return {
            "is_vulnerability": False,
            "severity": "LOW",
            "reason": "Request accepted but payload not reflected — verify manually",
        }
    return {
        "is_vulnerability": False,
        "severity": "INFO",
        "reason": f"Server returned {status}",
    }


def _classify_broken_auth(status: int) -> Dict[str, Any]:
    if 200 <= status < 300:
        return {
            "is_vulnerability": True,
            "severity": "HIGH",
            "reason": f"Endpoint returned {status} without authentication",
        }
    if status in (401, 403):
        return {
            "is_vulnerability": False,
            "severity": "INFO",
            "reason": f"Endpoint correctly required authentication ({status})",
        }
    return {
        "is_vulnerability": False,
        "severity": "LOW",
        "reason": f"Unexpected status {status} for unauthenticated request",
    }


def _classify_mass_assignment(status: int, body_lower: str) -> Dict[str, Any]:
    if 200 <= status < 300:
        return {
            "is_vulnerability": True,
            "severity": "MEDIUM",
            "reason": "Privileged field assignment accepted — verify the field was actually persisted",
        }
    if status in (400, 403, 422):
        return {
            "is_vulnerability": False,
            "severity": "INFO",
            "reason": f"Server rejected mass-assignment payload ({status})",
        }
    return {
        "is_vulnerability": False,
        "severity": "LOW",
        "reason": f"Server returned {status}",
    }


def _classify_bola(status: int) -> Dict[str, Any]:
    if 200 <= status < 300:
        return {
            "is_vulnerability": True,
            "severity": "HIGH",
            "reason": "Successfully accessed another user's resource",
        }
    if status in (401, 403, 404):
        return {
            "is_vulnerability": False,
            "severity": "INFO",
            "reason": f"Access denied as expected ({status})",
        }
    return {
        "is_vulnerability": False,
        "severity": "LOW",
        "reason": f"Unexpected status {status}",
    }


def _classify_one(finding: Dict[str, Any]) -> Dict[str, Any]:
    if finding.get("error") or not finding.get("status_code"):
        return {
            "is_vulnerability": False,
            "severity": "INFO",
            "reason": finding.get("error") or "No response from target",
        }

    status = int(finding.get("status_code") or 0)
    body_lower = str(finding.get("response_body") or "").lower()
    payload_lower = str(finding.get("payload") or "").lower()
    attack = str(finding.get("attack_type") or "").upper()

    if attack == "SQL_INJECTION":
        return _classify_sql_injection(status, body_lower)
    if attack == "XSS":
        return _classify_xss(status, payload_lower, body_lower)
    if attack == "BROKEN_AUTH":
        return _classify_broken_auth(status)
    if attack == "MASS_ASSIGNMENT":
        return _classify_mass_assignment(status, body_lower)
    if attack == "BOLA":
        return _classify_bola(status)

    # Unknown attack type — be conservative.
    return {
        "is_vulnerability": False,
        "severity": "INFO",
        "reason": f"Unhandled attack_type={attack}; status={status}",
    }


def classify_results(raw_results: Dict[str, Any]) -> Dict[str, Any]:
    """Take the raw runner output and attach is_vulnerability/severity/reason
    to each finding. Adds aggregate counts to meta."""
    findings_in: List[Dict[str, Any]] = list(raw_results.get("findings") or [])
    findings_out: List[Dict[str, Any]] = []
    severity_counts = {"HIGH": 0, "MEDIUM": 0, "LOW": 0, "INFO": 0}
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
        findings_out.append({**f, **label})

    log.info(
        "classification done: %d findings | vulns=%d | severity_counts=%s",
        len(findings_out), vuln_total, severity_counts,
    )
    return {
        "status": "ok",
        "findings": findings_out,
        "meta": {
            **(raw_results.get("meta") or {}),
            "vulnerabilities_total": vuln_total,
            "severity_counts": severity_counts,
        },
    }
