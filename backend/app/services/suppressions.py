"""Load and apply finding suppressions."""
from __future__ import annotations

from typing import Any, Dict, List, Set

from app.services.finding_fingerprint import finding_fingerprint


def load_suppressed_fingerprints(supabase, user_id: str) -> Set[str]:
    if not user_id:
        return set()
    try:
        resp = (
            supabase.table("finding_suppressions")
            .select("fingerprint")
            .eq("user_id", user_id)
            .execute()
        )
        rows = getattr(resp, "data", None) or []
        return {str(r.get("fingerprint")) for r in rows if r.get("fingerprint")}
    except Exception:
        return set()


def apply_suppressions_to_results(
    results: Dict[str, Any],
    suppressed: Set[str],
) -> Dict[str, Any]:
    if not suppressed:
        return results

    findings = list(results.get("findings") or [])
    meta = dict(results.get("meta") or {})
    severity_counts = {k: 0 for k in ("CRITICAL", "HIGH", "MEDIUM", "LOW", "INFO")}
    vuln_total = 0
    updated: List[Dict[str, Any]] = []

    for finding in findings:
        fp = finding_fingerprint(finding)
        is_suppressed = fp in suppressed
        item = {**finding, "suppressed": is_suppressed}
        if is_suppressed:
            item["is_vulnerability"] = False
            item["suppression_reason"] = item.get("suppression_reason") or "Marked as false positive"
        updated.append(item)

        if item.get("is_vulnerability"):
            vuln_total += 1
            sev = str(item.get("severity") or "INFO").upper()
            severity_counts[sev] = severity_counts.get(sev, 0) + 1

    meta["vulnerabilities_total"] = vuln_total
    meta["severity_counts"] = severity_counts
    meta["suppressed_count"] = sum(1 for f in updated if f.get("suppressed"))

    return {**results, "findings": updated, "meta": meta}
