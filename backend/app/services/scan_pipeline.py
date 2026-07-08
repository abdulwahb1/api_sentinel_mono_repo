"""Shared scan execution pipeline for UI and CI routes."""
from __future__ import annotations

import logging
import time
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from app.services import get_generator
from app.services.classifier import classify_results
from app.services.docker_runner import run_security_tests
from app.services.notifications import notify_scan_complete
from app.services.rate_limit import append_rate_limit_cases, parse_burst_size
from app.services.risk_engine import score_endpoints
from app.services.suppressions import apply_suppressions_to_results, load_suppressed_fingerprints
from app.storage import save_report

log = logging.getLogger("app.scan")

_RISK_LABEL_FOR_GENERATOR = {"HIGH": "HIGH", "MED": "MEDIUM", "LOW": "LOW"}


def _short(s: Any, limit: int = 80) -> str:
    text = str(s).replace("\n", " ")
    return text if len(text) <= limit else text[:limit] + f"…(+{len(text)-limit})"


def generate_test_cases(scored_endpoints: list[dict]) -> list[dict]:
    gen = get_generator()
    if gen is None:
        log.warning("generator unavailable; every endpoint will get empty test_cases")
    enriched: list[dict] = []
    for ep_index, ep in enumerate(scored_endpoints):
        method = str(ep.get("method", "GET"))
        path = str(ep.get("path", "/"))
        risk_label = _RISK_LABEL_FOR_GENERATOR.get(str(ep.get("risk", "")).upper(), "LOW")

        test_cases: list[dict] = []
        if gen is not None:
            t0 = time.perf_counter()
            try:
                test_cases = gen.generate(method=method, path=path, risk_level=risk_label)
            except Exception:
                log.exception("e%d: generator failed for %s %s", ep_index, method, path)
                test_cases = []
            dt = time.perf_counter() - t0
            log.info(
                "e%d: generated %d cases for %s %s (risk=%s) in %.2fs",
                ep_index,
                len(test_cases),
                method,
                path,
                risk_label,
                dt,
            )
            for i, c in enumerate(test_cases):
                log.info(
                    "e%d.c%d: %s @ %s  payload=%s",
                    ep_index,
                    i,
                    c.get("attack_type"),
                    c.get("injection_point"),
                    _short(c.get("payload"), 100),
                )
        enriched.append({**ep, "test_cases": test_cases})
    return enriched


def execute_scan(
    *,
    endpoints: List[Dict[str, Any]],
    bearer_auth: Optional[Dict[str, Any]] = None,
    upload_id: Optional[str] = None,
    user_id: Optional[str] = None,
    base_url_override: Optional[str] = None,
    check_rate_limiting: bool = True,
    rate_limit_burst_size: Optional[int] = None,
    persist: bool = True,
    supabase=None,
    settings=None,
    env_profile_id: Optional[str] = None,
    env_profile_name: Optional[str] = None,
) -> Dict[str, Any]:
    from flask import current_app

    settings = settings or current_app.config["SETTINGS"]
    burst_size = (
        rate_limit_burst_size
        if rate_limit_burst_size is not None
        else parse_burst_size("")
    )

    if base_url_override:
        endpoints = [
            {**ep, "base_url": base_url_override} if isinstance(ep, dict) else ep
            for ep in endpoints
        ]

    scan_t0 = time.perf_counter()
    risks = score_endpoints(endpoints)
    enriched_endpoints = generate_test_cases(risks.get("endpoints", []))
    enriched_endpoints = append_rate_limit_cases(
        enriched_endpoints,
        enabled=check_rate_limiting,
        burst_size=burst_size,
    )
    risks["endpoints"] = enriched_endpoints
    test_cases_total = sum(len(ep.get("test_cases") or []) for ep in enriched_endpoints)

    raw_results = run_security_tests(
        endpoints=enriched_endpoints,
        risks=risks,
        auth=bearer_auth,
    )
    classified = classify_results(raw_results)

    if user_id and supabase is not None:
        suppressed = load_suppressed_fingerprints(supabase, user_id)
        classified = apply_suppressions_to_results(classified, suppressed)

    classified_meta = classified.get("meta") or {}

    report_id = str(uuid.uuid4())
    target_base_url = base_url_override or (
        endpoints[0].get("base_url") if endpoints else None
    )
    severity_counts = classified_meta.get("severity_counts", {})

    report = {
        "id": report_id,
        "upload_id": upload_id,
        "user_id": user_id,
        "summary": {
            "endpoints_total": len(endpoints),
            "target_base_url": target_base_url,
            "risk_counts": risks.get("counts", {}),
            "test_cases_total": test_cases_total,
            "vulnerabilities_total": classified_meta.get("vulnerabilities_total", 0),
            "severity_counts": severity_counts,
            "connection_errors": classified_meta.get("connection_errors", 0),
            "successful_requests": classified_meta.get("successful_requests", 0),
            "target_reachable": classified_meta.get("target_reachable", True),
            "scan_inconclusive": classified_meta.get("scan_inconclusive", False),
        },
        "risks": risks,
        "results": classified,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }

    if persist:
        save_report(report)
        if supabase is not None and user_id:
            index_row = {
                "id": report_id,
                "upload_id": upload_id,
                "user_id": user_id,
                "target_base_url": target_base_url,
                "endpoints_total": len(endpoints),
                "test_cases_total": test_cases_total,
                "vulnerabilities_total": classified_meta.get("vulnerabilities_total", 0),
                "severity_counts": severity_counts,
                "created_at": report["created_at"],
            }
            if env_profile_id:
                index_row["env_profile_id"] = env_profile_id
            if env_profile_name:
                index_row["env_profile_name"] = env_profile_name
            supabase.table(settings.report_index_table).insert(index_row).execute()

        if supabase is not None:
            notify_scan_complete(
                supabase=supabase,
                user_id=user_id,
                report=report,
                reports_table=settings.reports_table,
            )

    log.info(
        "── SCAN DONE ── report=%s cases=%d vulns=%d in %.2fs",
        report_id,
        test_cases_total,
        classified_meta.get("vulnerabilities_total", 0),
        time.perf_counter() - scan_t0,
    )
    return report


def evaluate_ci_gate(
    report: Dict[str, Any],
    *,
    fail_on_severity: Optional[List[str]] = None,
    max_vulnerabilities: Optional[int] = None,
) -> Dict[str, Any]:
    summary = report.get("summary") or {}
    severity_counts = summary.get("severity_counts") or {}
    vuln_total = int(summary.get("vulnerabilities_total") or 0)

    thresholds = [s.upper() for s in (fail_on_severity or ["CRITICAL", "HIGH"])]
    blocking = sum(int(severity_counts.get(level, 0) or 0) for level in thresholds)

    passed = True
    reasons: List[str] = []

    if max_vulnerabilities is not None and vuln_total > max_vulnerabilities:
        passed = False
        reasons.append(
            f"vulnerabilities_total {vuln_total} exceeds max {max_vulnerabilities}"
        )

    if blocking > 0:
        passed = False
        reasons.append(
            f"{blocking} finding(s) at or above {', '.join(thresholds)} severity"
        )

    return {
        "passed": passed,
        "reasons": reasons,
        "vulnerabilities_total": vuln_total,
        "severity_counts": severity_counts,
    }
