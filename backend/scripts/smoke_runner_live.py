"""
Live smoke test for the executor + classifier.

Spins up a tiny in-process HTTP echo server on 127.0.0.1, then calls
run_security_tests against it with hand-crafted cases that exercise every
injection_point (body / query / header / path) and every directive the
generator can emit. Prints what the server *actually received* so you can
verify that the translator built the request you expected.

Run from project root:

    python3 scripts/smoke_runner_live.py
"""
from __future__ import annotations

import json
import socket
import sys
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path


def _free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class _EchoHandler(BaseHTTPRequestHandler):
    """Records each request and echoes a small JSON payload."""

    received: list[dict] = []

    def log_message(self, format, *args):  # noqa: A002 - silence stderr noise
        pass

    def _record(self) -> None:
        length = int(self.headers.get("Content-Length") or 0)
        body = self.rfile.read(length).decode("utf-8", errors="replace") if length else ""
        self.__class__.received.append({
            "method": self.command,
            "path": self.path,
            "headers": {k: v for k, v in self.headers.items()},
            "body": body,
        })

    def _respond(self) -> None:
        self._record()

        # Choose a status that exercises classifier branches:
        # - GET /reflect?* -> 200, echoes payload (XSS reflect path, if used)
        # - everything else -> 200 OK with simple JSON
        body = json.dumps({"ok": True, "path": self.path}).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    do_GET = _respond
    do_POST = _respond
    do_PUT = _respond
    do_PATCH = _respond
    do_DELETE = _respond


def main() -> int:
    project_root = Path(__file__).resolve().parent.parent
    sys.path.insert(0, str(project_root))

    port = _free_port()
    server = HTTPServer(("127.0.0.1", port), _EchoHandler)
    t = threading.Thread(target=server.serve_forever, daemon=True)
    t.start()
    base_url = f"http://127.0.0.1:{port}"
    print(f"Echo server listening at {base_url}")

    try:
        from app.services.docker_runner import run_security_tests
        from app.services.classifier import classify_results

        endpoint = {
            "method": "POST",
            "path": "/api/users/{id}",
            "auth_required": False,
            "base_url": base_url,
            "path_params": ["id"],
            "query_params": ["limit"],
            "has_body": True,
            "risk": "HIGH",
            "test_cases": [
                {"attack_type": "SQL_INJECTION", "injection_point": "body",   "payload": "{\"username\": \"admin\", \"password\": \"' OR 1=1--\"}"},
                {"attack_type": "SQL_INJECTION", "injection_point": "query",  "payload": "' OR 1=1--"},
                {"attack_type": "XSS",           "injection_point": "body",   "payload": "<script>alert(1)</script>"},
                {"attack_type": "MASS_ASSIGNMENT","injection_point": "body",  "payload": "{\"role\":\"admin\"}"},
                {"attack_type": "BROKEN_AUTH",   "injection_point": "header", "payload": "(no token sent)"},
                {"attack_type": "BROKEN_AUTH",   "injection_point": "header", "payload": "Bearer forged.jwt.token"},
                {"attack_type": "BOLA",          "injection_point": "path",   "payload": "(change id to another user id)"},
                {"attack_type": "BOLA",          "injection_point": "path",   "payload": "9999"},
            ],
        }

        raw = run_security_tests(
            endpoints=[endpoint],
            risks={"counts": {"HIGH": 1, "MED": 0, "LOW": 0}},
            auth={"type": "bearer", "token": "originaltoken"},
        )
        classified = classify_results(raw)

        print("\n=== requests as RECEIVED by echo server ===")
        for i, req in enumerate(_EchoHandler.received):
            print(f"\n[{i}] {req['method']} {req['path']}")
            for k in ("Authorization", "User-Agent", "Content-Type"):
                if k in req["headers"]:
                    print(f"    {k}: {req['headers'][k]}")
            if req["body"]:
                print(f"    body: {req['body']}")

        print("\n=== classifier output (per-case) ===")
        for f in classified["findings"]:
            print(
                f"  - {f['attack_type']:16} @ {f['injection_point']:6}  "
                f"status={f['status_code']:>3}  vuln={f['is_vulnerability']}  "
                f"severity={f['severity']:7}  reason={f['reason']}"
            )

        print("\n=== meta ===")
        print(json.dumps(classified["meta"], indent=2))

        return 0

    finally:
        server.shutdown()


if __name__ == "__main__":
    raise SystemExit(main())
