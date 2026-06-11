"""Stable fingerprint for findings — used by suppressions and compare."""
from __future__ import annotations

from typing import Any, Dict


def finding_fingerprint(finding: Dict[str, Any]) -> str:
    parts = [
        str(finding.get("endpoint") or ""),
        str(finding.get("attack_type") or ""),
        str(finding.get("injection_point") or ""),
        str(finding.get("payload") or ""),
    ]
    return "::".join(parts)
