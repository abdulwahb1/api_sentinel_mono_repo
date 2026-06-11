"""Map attack types to OWASP API Security Top 10 (2023) categories."""
from __future__ import annotations

from typing import Any, Dict, Optional

# OWASP API Security Top 10 2023
OWASP_API_TOP_10: Dict[str, str] = {
    "API1": "Broken Object Level Authorization",
    "API2": "Broken Authentication",
    "API3": "Broken Object Property Level Authorization",
    "API4": "Unrestricted Resource Consumption",
    "API5": "Broken Function Level Authorization",
    "API6": "Unrestricted Access to Sensitive Business Flows",
    "API7": "Server Side Request Forgery",
    "API8": "Security Misconfiguration",
    "API9": "Improper Inventory Management",
    "API10": "Unsafe Consumption of APIs",
}

_ATTACK_TO_OWASP: Dict[str, str] = {
    "BOLA": "API1",
    "IDOR": "API1",
    "INVALID_ID": "API1",
    "BROKEN_AUTH": "API2",
    "BROKEN_AUTHENTICATION": "API2",
    "SQL_INJECTION": "API8",
    "SQLI": "API8",
    "NOSQL_INJECTION": "API8",
    "NOSQLI": "API8",
    "XSS": "API8",
    "SSTI": "API8",
    "LFI": "API8",
    "COMMAND_INJECTION": "API8",
    "CMD_INJECTION": "API8",
    "MASS_ASSIGNMENT": "API3",
    "RATE_LIMITING": "API4",
    "RATE_LIMIT": "API4",
    "THROTTLING": "API4",
}


def map_attack_to_owasp(attack_type: Optional[str]) -> Dict[str, Any]:
    key = str(attack_type or "").strip().upper().replace(" ", "_")
    code = _ATTACK_TO_OWASP.get(key)
    if not code:
        return {"owasp_id": None, "owasp_name": None}
    return {"owasp_id": code, "owasp_name": OWASP_API_TOP_10.get(code)}


def enrich_finding(finding: Dict[str, Any]) -> Dict[str, Any]:
    owasp = map_attack_to_owasp(finding.get("attack_type"))
    return {**finding, **owasp}
