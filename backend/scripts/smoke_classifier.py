"""
Offline smoke test for the rule-based classifier.

Exercises every attack_type branch with hand-crafted runner findings —
no HTTP server or model required.

Run from project root:

    python3 scripts/smoke_classifier.py
"""
from __future__ import annotations

import sys
from pathlib import Path


def _finding(**kwargs: object) -> dict:
    base = {
        "endpoint": "POST /api/users/login",
        "attack_type": "SQL_INJECTION",
        "injection_point": "body",
        "payload": "' OR 1=1--",
        "status_code": 200,
        "response_body": "",
        "error": None,
    }
    base.update(kwargs)
    return base


CASES: list[tuple[dict, bool, str]] = [
    # attack, expected is_vulnerability, expected severity substring
    (_finding(status_code=500, response_body="You have an error in your SQL syntax"), True, "HIGH"),
    (_finding(status_code=500, response_body="Internal Server Error"), True, "MEDIUM"),
    (_finding(status_code=500, response_body=""), False, "LOW"),
    (_finding(status_code=400, response_body="invalid input"), False, "INFO"),
    (_finding(status_code=200, response_body='{"ok":true}'), True, "MEDIUM"),
    (
        _finding(
            attack_type="XSS",
            payload="<script>alert(1)</script>",
            response_body="<script>alert(1)</script>",
            status_code=200,
        ),
        True,
        "MEDIUM",
    ),
    (
        _finding(attack_type="BROKEN_AUTH", injection_point="header", payload="(no token sent)", status_code=200, response_body='{"user":"admin"}'),
        True,
        "CRITICAL",
    ),
    (
        _finding(attack_type="BROKEN_AUTH", injection_point="header", payload="(no token sent)", status_code=401),
        False,
        "INFO",
    ),
    (
        _finding(attack_type="BOLA", injection_point="path", payload="9999", status_code=200, response_body='{"email":"other@x.com"}'),
        True,
        "CRITICAL",
    ),
    (
        _finding(attack_type="MASS_ASSIGNMENT", payload='{"role":"admin"}', status_code=200, response_body='{"role":"admin"}'),
        True,
        "CRITICAL",
    ),
    (
        _finding(attack_type="NOSQL_INJECTION", payload='{"$ne":null}', status_code=200, response_body='{"users":[]}'),
        True,
        "HIGH",
    ),
    (
        _finding(attack_type="SSTI", payload="{{7*7}}", status_code=200, response_body="result: 49"),
        True,
        "MEDIUM",
    ),
    (
        _finding(attack_type="LFI", payload="../../etc/passwd", status_code=200, response_body="root:x:0:0"),
        True,
        "HIGH",
    ),
    (
        _finding(attack_type="COMMAND_INJECTION", payload="; id", status_code=200, response_body="uid=0(root)"),
        True,
        "HIGH",
    ),
    (
        _finding(attack_type="INVALID_ID", injection_point="path", payload="not-a-uuid", status_code=404),
        False,
        "INFO",
    ),
    (
        _finding(status_code=0, error="ConnectError: connection refused"),
        False,
        "INFO",
    ),
    (
        _finding(
            attack_type="RATE_LIMITING",
            injection_point="burst",
            payload="25",
            status_code=429,
            burst_stats={
                "request_count": 25,
                "success": 20,
                "rate_limited": 5,
                "throttled_other": 0,
                "errors": 0,
                "first_rate_limit_at": 21,
                "rate_limit_headers": ["Retry-After"],
            },
        ),
        False,
        "INFO",
    ),
    (
        _finding(
            attack_type="RATE_LIMITING",
            injection_point="burst",
            payload="25",
            status_code=200,
            burst_stats={
                "request_count": 25,
                "success": 25,
                "rate_limited": 0,
                "throttled_other": 0,
                "errors": 0,
            },
        ),
        True,
        "MEDIUM",
    ),
]


def main() -> int:
    project_root = Path(__file__).resolve().parent.parent
    sys.path.insert(0, str(project_root))

    from app.services.classifier import classify_results

    raw = {
        "status": "ok",
        "findings": [c[0] for c in CASES],
        "meta": {"cases_executed": len(CASES)},
    }
    out = classify_results(raw)
    failed = 0

    print(f"classified {len(out['findings'])} findings\n")
    for i, (finding, expect_vuln, expect_sev) in enumerate(CASES):
        label = out["findings"][i]
        ok = label["is_vulnerability"] == expect_vuln and label["severity"] == expect_sev
        mark = "OK" if ok else "FAIL"
        if not ok:
            failed += 1
        print(
            f"[{mark}] {finding['attack_type']:18} status={finding.get('status_code'):>3}  "
            f"vuln={label['is_vulnerability']!s:5} (exp {expect_vuln!s:5})  "
            f"sev={label['severity']:8} (exp {expect_sev})  "
            f"reason={label['reason'][:60]}"
        )

    print(f"\nmeta: {out['meta'].get('severity_counts')}")
    print(f"vulnerabilities_total: {out['meta'].get('vulnerabilities_total')}")

    if failed:
        print(f"\n{failed} case(s) failed", file=sys.stderr)
        return 1
    print("\nAll classifier smoke cases passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
