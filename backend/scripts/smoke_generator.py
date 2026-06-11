"""
Smoke test for the fine-tuned CodeT5+ test-case generator.

Run from project root:

    python3 scripts/smoke_generator.py

Exits 0 and prints a few generated cases on success. Exits non-zero with a
clear message if the model dir / dependencies aren't ready.
"""
from __future__ import annotations

import json
import os
import sys
import time
from pathlib import Path


def main() -> int:
    project_root = Path(__file__).resolve().parent.parent

    try:
        from dotenv import load_dotenv
        load_dotenv(project_root / ".env")
    except ImportError:
        pass

    model_dir = Path(os.getenv("MODEL_DIR", "models/codet5p-apisentinel"))
    if not model_dir.is_absolute():
        model_dir = project_root / model_dir

    print(f"Loading model from: {model_dir}")
    if not model_dir.exists():
        print(f"  -> directory does not exist", file=sys.stderr)
        return 2

    expected = {"config.json", "tokenizer.json"}
    have = {p.name for p in model_dir.iterdir()}
    missing = expected - have
    if missing:
        print(f"  -> missing expected files: {sorted(missing)}", file=sys.stderr)
        print(f"     contents: {sorted(have)}", file=sys.stderr)
        return 3

    sys.path.insert(0, str(project_root))
    try:
        from app.services.test_case_generator import TestCaseGenerator
    except ImportError as exc:
        print(f"  -> could not import TestCaseGenerator: {exc}", file=sys.stderr)
        print("     pip install torch transformers", file=sys.stderr)
        return 4

    t0 = time.perf_counter()
    gen = TestCaseGenerator(model_dir=model_dir)
    print(f"Loaded in {time.perf_counter() - t0:.2f}s on device={gen.device}")

    samples = [
        {"method": "POST", "path": "/api/users/login", "risk_level": "HIGH"},
        {"method": "GET",  "path": "/api/products",    "risk_level": "LOW"},
        {"method": "PUT",  "path": "/api/users/{id}",  "risk_level": "MEDIUM"},
    ]
    for s in samples:
        print(f"\n-- {s['method']} {s['path']}  (risk={s['risk_level']}) --")
        t0 = time.perf_counter()
        cases = gen.generate(**s)
        dt = time.perf_counter() - t0
        print(f"   {len(cases)} cases in {dt:.2f}s")
        print(json.dumps(cases, indent=2))

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
