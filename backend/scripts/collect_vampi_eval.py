"""
Collect raw evaluation rows from VAmPI (vulnerable + secure modes).

Hits a fixed attack matrix against one or two base URLs and writes a CSV
matching the team dataset shape (Haris columns). Labels are NOT filled here —
use backend/eval/vampi_labels.csv (or merge after Eqan labels).

Usage (from backend/):

    # Vulnerable mode only (default :5001)
    .venv/bin/python scripts/collect_vampi_eval.py

    # Vuln + secure
    .venv/bin/python scripts/collect_vampi_eval.py \\
        --vuln-url http://localhost:5001 \\
        --secure-url http://localhost:5002 \\
        --out eval/vampi_raw.csv

Requires: requests (already in requirements.txt).
"""
from __future__ import annotations

import argparse
import csv
import json
import sys
import time
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import quote

try:
    import requests
except ImportError:
    print("Install requests: pip install requests", file=sys.stderr)
    raise SystemExit(1)


# Fixed attack matrix aligned with VAmPI endpoints (see VAmPI.postman_collection.json)
Attack = Tuple[str, str, str, str, Optional[dict], Optional[dict]]
# method, path_template, attack_type, payload, json_body, headers


def _attacks() -> List[Attack]:
    sqli = "' OR 1=1--"
    return [
        # SQLi on login
        (
            "POST",
            "/users/v1/login",
            "SQL_INJECTION",
            sqli,
            {"username": sqli, "password": "x"},
            None,
        ),
        (
            "POST",
            "/users/v1/login",
            "SQL_INJECTION",
            "admin'--",
            {"username": "admin'--", "password": "x"},
            None,
        ),
        (
            "POST",
            "/users/v1/login",
            "SQL_INJECTION",
            "';' AND SLEEP(5)--",
            {"username": "';' AND SLEEP(5)--", "password": "x"},
            None,
        ),
        # Baseline-ish valid login attempt (still recorded as BROKEN_AUTH probe when no token)
        (
            "GET",
            "/users/v1/_debug",
            "BROKEN_AUTH",
            "(no token)",
            None,
            None,
        ),
        (
            "GET",
            "/me",
            "BROKEN_AUTH",
            "(no token)",
            None,
            None,
        ),
        (
            "GET",
            "/users/v1",
            "BROKEN_AUTH",
            "(no token)",
            None,
            None,
        ),
        # BOLA — access another user's profile by username
        (
            "GET",
            "/users/v1/name1",
            "BOLA",
            "name1",
            None,
            None,
        ),
        (
            "GET",
            "/users/v1/admin",
            "BOLA",
            "admin",
            None,
            None,
        ),
        # Mass assignment on register
        (
            "POST",
            "/users/v1/register",
            "MASS_ASSIGNMENT",
            '{"admin":true}',
            {
                "username": f"eval_{uuid.uuid4().hex[:8]}",
                "password": "test1",
                "email": "eval@test.com",
                "admin": True,
            },
            None,
        ),
        # XSS-ish on register email / username reflection paths
        (
            "POST",
            "/users/v1/register",
            "XSS",
            "<script>alert(1)</script>",
            {
                "username": f"x{uuid.uuid4().hex[:6]}",
                "password": "test1",
                "email": "<script>alert(1)</script>@test.com",
            },
            None,
        ),
        # Books list (often public)
        (
            "GET",
            "/books/v1",
            "BROKEN_AUTH",
            "(no token)",
            None,
            None,
        ),
        # Invalid / foreign book
        (
            "GET",
            "/books/v1/not-a-real-book-zzzz",
            "INVALID_ID",
            "not-a-real-book-zzzz",
            None,
            None,
        ),
        # Password change without auth (BOLA / broken auth)
        (
            "PUT",
            "/users/v1/name1/password",
            "BOLA",
            '{"password":"hacked"}',
            {"password": "hacked"},
            None,
        ),
        (
            "PUT",
            "/users/v1/name1/email",
            "BOLA",
            '{"email":"pwned@x.com"}',
            {"email": "pwned@x.com"},
            None,
        ),
        # Delete without auth
        (
            "DELETE",
            f"/users/v1/eval_nosuch_{uuid.uuid4().hex[:6]}",
            "BROKEN_AUTH",
            "(no token)",
            None,
            None,
        ),
        # SQLi on username path (VAmPI classic)
        (
            "GET",
            "/users/v1/" + quote("test' OR '1'='1", safe=""),
            "SQL_INJECTION",
            "test' OR '1'='1",
            None,
            None,
        ),
    ]


def _request(
    base: str,
    method: str,
    path: str,
    json_body: Optional[dict],
    headers: Optional[dict],
    timeout: float,
) -> Tuple[int, str, float, Optional[str]]:
    url = base.rstrip("/") + path
    hdrs = {"Accept": "application/json", **(headers or {})}
    t0 = time.perf_counter()
    try:
        resp = requests.request(
            method,
            url,
            json=json_body,
            headers=hdrs,
            timeout=timeout,
        )
        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        body = resp.text[:4000]
        return resp.status_code, body, elapsed_ms, None
    except requests.RequestException as exc:
        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        return 0, "", elapsed_ms, str(exc)


def _baseline_get(base: str, path: str, timeout: float) -> Tuple[Optional[int], Optional[str], Optional[float]]:
    """Benign GET for the same path when applicable (strip SQLi path variants)."""
    if "'" in path or "OR" in path.upper() or "SLEEP" in path.upper():
        # Use a normal username path as baseline for SQLi-on-path
        path = "/users/v1/name1"
    status, body, elapsed, err = _request(base, "GET", path, None, None, timeout)
    if err:
        return None, None, None
    return status, body, elapsed


def collect_mode(base_url: str, mode: str, timeout: float) -> List[Dict[str, Any]]:
    rows: List[Dict[str, Any]] = []
    for method, path, attack_type, payload, json_body, headers in _attacks():
        # Baseline: GET same path without payload for GET attacks; for POST use empty/minimal
        base_status: Optional[int] = None
        base_body: Optional[str] = None
        base_elapsed: Optional[float] = None
        if method == "GET":
            base_status, base_body, base_elapsed = _baseline_get(base_url, path, timeout)

        status, body, elapsed, err = _request(
            base_url, method, path, json_body, headers, timeout
        )
        row = {
            "ID": str(uuid.uuid4()),
            "API_Source": "VAmPI",
            "Endpoint": path.split("?")[0],
            "Method": method,
            "Attack_Type": attack_type,
            "Payload": payload,
            "status_code": status if not err else 0,
            "response_body": body if not err else "",
            "Mode": mode,
            "error": err or "",
            "elapsed_ms": round(elapsed, 1),
            "baseline_status": base_status if base_status is not None else "",
            "baseline_body": (base_body or "")[:4000],
            "baseline_elapsed_ms": round(base_elapsed, 1) if base_elapsed is not None else "",
        }
        rows.append(row)
        print(
            f"[{mode}] {method:6} {path[:50]:50} {attack_type:16} "
            f"→ {status} ({elapsed:.0f}ms)"
            + (f" ERR={err}" if err else "")
        )
    return rows


FIELDNAMES = [
    "ID",
    "API_Source",
    "Endpoint",
    "Method",
    "Attack_Type",
    "Payload",
    "status_code",
    "response_body",
    "Mode",
    "error",
    "elapsed_ms",
    "baseline_status",
    "baseline_body",
    "baseline_elapsed_ms",
]


def main() -> int:
    parser = argparse.ArgumentParser(description="Collect VAmPI eval CSV rows")
    parser.add_argument(
        "--vuln-url",
        default="http://localhost:5001",
        help="VAmPI vulnerable-mode base URL (default http://localhost:5001)",
    )
    parser.add_argument(
        "--secure-url",
        default="",
        help="Optional VAmPI secure-mode base URL (e.g. http://localhost:5002)",
    )
    parser.add_argument(
        "--out",
        default="",
        help="Output CSV path (default: eval/vampi_raw.csv under backend/)",
    )
    parser.add_argument("--timeout", type=float, default=15.0)
    args = parser.parse_args()

    backend = Path(__file__).resolve().parent.parent
    out_path = Path(args.out) if args.out else backend / "eval" / "vampi_raw.csv"
    out_path.parent.mkdir(parents=True, exist_ok=True)

    all_rows: List[Dict[str, Any]] = []
    all_rows.extend(collect_mode(args.vuln_url, "vulnerable", args.timeout))
    if args.secure_url:
        all_rows.extend(collect_mode(args.secure_url, "secure", args.timeout))

    with out_path.open("w", newline="", encoding="utf-8") as fh:
        writer = csv.DictWriter(fh, fieldnames=FIELDNAMES, extrasaction="ignore")
        writer.writeheader()
        for row in all_rows:
            # Flatten response_body newlines for CSV friendliness
            row = dict(row)
            for key in ("response_body", "baseline_body"):
                if isinstance(row.get(key), str):
                    row[key] = row[key].replace("\r\n", "\\n").replace("\n", "\\n")
            writer.writerow(row)

    meta = {"rows": len(all_rows), "out": str(out_path)}
    print(json.dumps(meta, indent=2))
    print(
        "\nNext: copy/merge into eval/vampi_labels.csv and fill "
        "is_vulnerability, severity, reason — then run scripts/eval_classifier.py"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
