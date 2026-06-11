"""
End-to-end smoke test of POST /api/scan, exercising:

    request -> score_endpoints -> CodeT5+ generator -> run_security_tests (stub)
            -> classify_results (stub) -> JSON response

Supabase is stubbed out so this script works offline / without a reports
table existing yet.

Run from project root:

    python3 scripts/smoke_scan_route.py
"""
from __future__ import annotations

import json
import sys
import time
import types
from pathlib import Path


def main() -> int:
    project_root = Path(__file__).resolve().parent.parent
    sys.path.insert(0, str(project_root))

    # Bypass JWT auth for offline smoke runs.
    import app.auth as auth_module

    auth_module.get_bearer_token = lambda: "smoke-test-token"  # type: ignore[method-assign]
    auth_module.verify_token = (  # type: ignore[method-assign]
        lambda _token: "00000000-0000-0000-0000-000000000001"
    )

    class _StubResp:
        data: list = []

    class _StubTable:
        def __init__(self, name: str) -> None:
            self.name = name

        def insert(self, *_a, **_kw):
            return self

        def select(self, *_a, **_kw):
            return self

        def eq(self, *_a, **_kw):
            return self

        def limit(self, *_a, **_kw):
            return self

        def execute(self):
            return _StubResp()

    class _StubClient:
        def table(self, name: str) -> _StubTable:
            return _StubTable(name)

    from app import create_app
    import app.db as db_module
    import app.mongo_db as mongo_db_module

    class _FakeCollection:
        def __init__(self) -> None:
            self.store: dict[str, dict] = {}

        def replace_one(self, filt: dict, doc: dict, upsert: bool = False) -> None:
            self.store[str(filt["_id"])] = doc

        def find_one(self, filt: dict) -> dict | None:
            return self.store.get(str(filt["_id"]))

    _reports = _FakeCollection()
    _swagger = _FakeCollection()

    class _FakeMongoDb:
        def __getitem__(self, name: str) -> _FakeCollection:
            if name == "reports":
                return _reports
            if name == "swagger_files":
                return _swagger
            return _FakeCollection()

    t0 = time.perf_counter()
    app = create_app()
    # Overwrite clients AFTER create_app() so route handlers use our stubs.
    db_module._client = _StubClient()  # type: ignore[attr-defined]
    mongo_db_module.get_mongo_db = lambda: _FakeMongoDb()  # type: ignore[method-assign]
    print(f"App boot took {time.perf_counter() - t0:.2f}s")
    gen = app.extensions.get("test_case_generator")
    print(f"Generator loaded: {gen is not None} (device={getattr(gen, 'device', None)})")
    if gen is None:
        print("  -> generator is None; check MODEL_DIR and the previous smoke test output.", file=sys.stderr)
        return 1

    client = app.test_client()

    # Use a deliberately-dead localhost port so the runner exercises its
    # full code path without needing an external service. Every request will
    # fail with "connection refused" and the classifier should label them
    # all as INFO (no vulnerability).
    base = "http://127.0.0.1:9"   # port 9 (discard) is almost never bound
    payload = {
        "endpoints": [
            {
                "method": "POST", "path": "/api/users/login", "auth_required": False,
                "base_url": base, "path_params": [], "query_params": [], "has_body": True,
            },
            {
                "method": "GET", "path": "/api/products", "auth_required": False,
                "base_url": base, "path_params": [], "query_params": ["limit"], "has_body": False,
            },
            {
                "method": "PUT", "path": "/api/users/{id}", "auth_required": False,
                "base_url": base, "path_params": ["id"], "query_params": [], "has_body": True,
            },
        ]
    }

    t0 = time.perf_counter()
    resp = client.post("/api/scan", json=payload)
    print(f"\nPOST /api/scan -> {resp.status_code} in {time.perf_counter() - t0:.2f}s")

    body = resp.get_json()
    if not body or not body.get("success"):
        print(json.dumps(body, indent=2))
        return 2

    report = body["data"]["report"]
    print("\nsummary:")
    print(json.dumps(report["summary"], indent=2))
    print("\nrisks.counts:")
    print(json.dumps(report["risks"]["counts"], indent=2))

    for ep in report["risks"]["endpoints"]:
        cases = ep.get("test_cases") or []
        print(f"\n{ep['method']} {ep['path']}  risk={ep.get('risk')}  cases={len(cases)}")
        for c in cases:
            print(f"   - {c['attack_type']:18} @ {c['injection_point']:8} : {c['payload']}")

    print("\nclassified findings (sample):")
    findings = report["results"].get("findings") or []
    print(f"  total findings: {len(findings)}")
    for f in findings[:6]:
        print(
            f"  - {f['endpoint']:30}  {f['attack_type']:16}  "
            f"status={f['status_code']:>3}  vuln={f['is_vulnerability']}  "
            f"severity={f['severity']:6}  reason={f['reason']}"
        )
    if len(findings) > 6:
        print(f"  ... and {len(findings) - 6} more")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
