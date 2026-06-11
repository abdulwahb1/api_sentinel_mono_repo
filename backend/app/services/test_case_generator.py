"""
test_case_generator.py
======================

Drop-in module for the API Sentinel Flask backend. Loads the fine-tuned
CodeT5+ model produced by `scripts/train_codet5p.py` (or the Colab notebook)
and exposes a single method that the pipeline calls per parsed endpoint.

Usage in the Flask app:

    from backend.test_case_generator import TestCaseGenerator

    gen = TestCaseGenerator(model_dir="models/codet5p-apisentinel")

    cases = gen.generate(method="POST", path="/api/users/login", risk_level="HIGH")
    # -> [
    #   {"attack_type": "SQL_INJECTION", "injection_point": "body", "payload": "' OR 1=1--"},
    #   {"attack_type": "BROKEN_AUTH",   "injection_point": "header", "payload": "(no token sent)"},
    #   ...
    # ]

Notes
-----
- The number of tests per call follows the project's risk engine:
    HIGH -> 6, MEDIUM -> 4, LOW -> 2.
  Pass `n=` to override.
- The model is sampled with diverse top-p / temperature, then results are
  deduplicated by (attack_type, injection_point, payload). If the model
  returns fewer unique cases than requested, we top up from a small
  rule-based fallback table (so the pipeline never produces zero tests).
"""

from __future__ import annotations

import re
import threading
from dataclasses import dataclass
from pathlib import Path
from typing import Iterable

import torch
from transformers import AutoTokenizer, T5ForConditionalGeneration


RISK_TO_N = {"HIGH": 6, "MEDIUM": 4, "LOW": 2}

_OUTPUT_RE = re.compile(
    r"attack:\s*(?P<attack>[A-Z_]+)\s*\|\s*location:\s*(?P<loc>[a-zA-Z_/]+)\s*\|\s*payload:\s*(?P<payload>.+)",
    re.IGNORECASE,
)

# Minimal safety net so the pipeline always emits at least N tests per endpoint,
# even if the model output fails to parse. Keyed by (method, risk_level).
_FALLBACK: dict[tuple[str, str], list[dict[str, str]]] = {
    ("POST", "HIGH"): [
        {"attack_type": "SQL_INJECTION", "injection_point": "body", "payload": "' OR 1=1--"},
        {"attack_type": "BROKEN_AUTH", "injection_point": "header", "payload": "(no token sent)"},
        {"attack_type": "XSS", "injection_point": "body", "payload": "<script>alert(1)</script>"},
        {"attack_type": "MASS_ASSIGNMENT", "injection_point": "body", "payload": '{"role":"admin"}'},
        {"attack_type": "RATE_LIMITING", "injection_point": "burst", "payload": "25"},
    ],
    ("GET", "LOW"): [
        {"attack_type": "BROKEN_AUTH", "injection_point": "header", "payload": "(no token sent)"},
        {"attack_type": "SQL_INJECTION", "injection_point": "query", "payload": "' OR 1=1--"},
    ],
}


@dataclass
class TestCase:
    attack_type: str
    injection_point: str
    payload: str

    def key(self) -> tuple[str, str, str]:
        return (self.attack_type, self.injection_point, self.payload)

    def as_dict(self) -> dict[str, str]:
        return {
            "attack_type": self.attack_type,
            "injection_point": self.injection_point,
            "payload": self.payload,
        }


class TestCaseGenerator:
    """Thread-safe wrapper around the fine-tuned CodeT5+ model."""

    def __init__(self, model_dir: str | Path, device: str | None = None) -> None:
        self.model_dir = Path(model_dir)
        if not self.model_dir.exists():
            raise FileNotFoundError(f"Model dir not found: {self.model_dir}")
        self.device = device or ("cuda" if torch.cuda.is_available() else "cpu")

        self.tokenizer = AutoTokenizer.from_pretrained(self.model_dir)
        self.model = T5ForConditionalGeneration.from_pretrained(self.model_dir).to(self.device)
        self.model.eval()
        self._lock = threading.Lock()

    @staticmethod
    def _build_prompt(method: str, path: str, risk_level: str) -> str:
        return (
            "Generate one API security test case for the following endpoint.\n"
            f"method: {method.upper()}\n"
            f"path: {path}\n"
            f"risk: {risk_level.upper()}"
        )

    @staticmethod
    def _parse(decoded: str) -> TestCase | None:
        m = _OUTPUT_RE.search(decoded.strip())
        if not m:
            return None
        return TestCase(
            attack_type=m.group("attack").upper().strip(),
            injection_point=m.group("loc").lower().strip(),
            payload=m.group("payload").strip(),
        )

    def _sample(self, prompt: str, n: int) -> list[TestCase]:
        with self._lock:
            inputs = self.tokenizer(prompt, return_tensors="pt").to(self.device)
            with torch.inference_mode():
                out = self.model.generate(
                    **inputs,
                    max_new_tokens=96,
                    do_sample=True,
                    top_p=0.92,
                    temperature=0.9,
                    num_return_sequences=max(n * 2, 4),  # oversample, dedupe later
                )
        decoded = self.tokenizer.batch_decode(out, skip_special_tokens=True)
        parsed: list[TestCase] = []
        for s in decoded:
            tc = self._parse(s)
            if tc is not None:
                parsed.append(tc)
        return parsed

    def _topup(self, current: list[TestCase], method: str, risk: str, n: int) -> list[TestCase]:
        if len(current) >= n:
            return current
        key = (method.upper(), risk.upper())
        fb = _FALLBACK.get(key) or _FALLBACK.get(("POST", "HIGH"))
        seen = {c.key() for c in current}
        for d in fb or []:
            tc = TestCase(**d)
            if tc.key() in seen:
                continue
            current.append(tc)
            seen.add(tc.key())
            if len(current) >= n:
                break
        return current

    def generate(
        self,
        method: str,
        path: str,
        risk_level: str,
        n: int | None = None,
    ) -> list[dict[str, str]]:
        """Return a list of unique test-case dicts for one endpoint."""
        risk_level = risk_level.upper()
        n = n if n is not None else RISK_TO_N.get(risk_level, 4)

        prompt = self._build_prompt(method, path, risk_level)
        samples = self._sample(prompt, n)

        unique: dict[tuple[str, str, str], TestCase] = {}
        for tc in samples:
            unique.setdefault(tc.key(), tc)

        result = list(unique.values())[:n]
        result = self._topup(result, method, risk_level, n)
        return [tc.as_dict() for tc in result]

    def generate_many(
        self,
        endpoints: Iterable[dict],
    ) -> list[dict]:
        """Convenience helper: take parsed-endpoint dicts and attach test cases."""
        out = []
        for ep in endpoints:
            risk = ep.get("risk_level") or self._infer_risk(ep["method"], ep["path"])
            cases = self.generate(ep["method"], ep["path"], risk)
            out.append({**ep, "risk_level": risk, "test_cases": cases})
        return out

    @staticmethod
    def _infer_risk(method: str, path: str) -> str:
        m = method.upper()
        p = path.lower()
        if m == "DELETE" or any(k in p for k in ("login", "auth", "admin", "password", "token", "register")):
            return "HIGH"
        if m in ("POST", "PUT", "PATCH"):
            return "MEDIUM"
        return "LOW"


__all__ = ["TestCaseGenerator", "TestCase"]
