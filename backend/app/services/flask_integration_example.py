"""
flask_integration_example.py
============================

Reference snippets showing how the API Sentinel Flask backend wires in the
fine-tuned CodeT5+ test-case generator.

This file is **not meant to be imported as-is** — it documents three patches
you apply to your existing Flask repo:

    1. app/__init__.py   (Flask app factory: load model once at startup)
    2. app/services/__init__.py (optional helper to read the singleton)
    3. app/routes/scan.py (call generator between risk engine and runner)

Copy the relevant blocks into the matching files in your backend repo.
"""

# ─────────────────────────────────────────────────────────────────────────────
# PATCH 1 — app/__init__.py  (Flask app factory)
# ─────────────────────────────────────────────────────────────────────────────
#
# from flask import Flask
# from .config import Config
# from .services.test_case_generator import TestCaseGenerator
#
# def create_app() -> Flask:
#     app = Flask(__name__)
#     app.config.from_object(Config)
#
#     # Load the fine-tuned CodeT5+ generator ONCE at startup. ~3-5s, ~700 MB RAM.
#     # We stash it on app.extensions so blueprints can read it via current_app.
#     app.extensions = getattr(app, "extensions", {})
#     app.extensions["test_case_generator"] = TestCaseGenerator(
#         model_dir=app.config["MODEL_DIR"],
#     )
#
#     # ... your existing blueprint registrations ...
#     from .routes.upload import bp as upload_bp
#     from .routes.scan   import bp as scan_bp
#     from .routes.report import bp as report_bp
#     app.register_blueprint(upload_bp)
#     app.register_blueprint(scan_bp)
#     app.register_blueprint(report_bp)
#     return app


# ─────────────────────────────────────────────────────────────────────────────
# PATCH 2 — app/services/__init__.py  (small helper, OPTIONAL but nice)
# ─────────────────────────────────────────────────────────────────────────────
#
# from flask import current_app
# from .test_case_generator import TestCaseGenerator
#
# def get_generator() -> TestCaseGenerator:
#     return current_app.extensions["test_case_generator"]


# ─────────────────────────────────────────────────────────────────────────────
# PATCH 3 — app/routes/scan.py  (wire generator into the pipeline)
# ─────────────────────────────────────────────────────────────────────────────
#
# from flask import Blueprint, jsonify, request
# from ..services import get_generator
# from ..services.risk_engine import score_endpoint     # rule-based
# from ..services.docker_runner import execute_case     # Haris' stub
# from ..services.classifier import classify_result     # Haris' stub
# from ..db import supabase
#
# bp = Blueprint("scan", __name__, url_prefix="/api")
#
# @bp.post("/scan")
# def scan():
#     payload = request.get_json(force=True)
#     upload_id = payload["upload_id"]
#
#     # 1) Load parsed endpoints for this upload from Supabase
#     row = (
#         supabase.table("uploads")
#         .select("endpoints")
#         .eq("id", upload_id)
#         .single()
#         .execute()
#     )
#     endpoints = row.data["endpoints"]   # list[dict] from swagger_parser.py
#
#     gen = get_generator()
#     findings = []
#
#     for ep in endpoints:
#         # 2) Risk engine (rule-based) → "HIGH" / "MEDIUM" / "LOW"
#         risk = score_endpoint(ep)
#
#         # 3) CodeT5+ → list of test cases (N depends on risk)
#         #    Each item: {"attack_type", "injection_point", "payload"}
#         cases = gen.generate(
#             method=ep["method"],
#             path=ep["path"],
#             risk_level=risk,
#         )
#
#         for case in cases:
#             # 4) Docker executor runs the case, returns status_code + body
#             exec_result = execute_case(
#                 base_url=ep["base_url"],
#                 method=ep["method"],
#                 path=ep["path"],
#                 case=case,
#             )
#
#             # 5) Rule-based classifier labels the result
#             label = classify_result(case, exec_result)
#             findings.append({
#                 "endpoint": f'{ep["method"]} {ep["path"]}',
#                 "risk_level": risk,
#                 "attack_type": case["attack_type"],
#                 "injection_point": case["injection_point"],
#                 "payload": case["payload"],
#                 "status_code": exec_result["status_code"],
#                 "response_body": exec_result["response_body"],
#                 "is_vulnerability": label["is_vulnerability"],
#                 "severity": label["severity"],
#                 "reason": label["reason"],
#             })
#
#     # 6) Persist a report row in Supabase
#     report = supabase.table("reports").insert({
#         "upload_id": upload_id,
#         "findings": findings,
#     }).execute()
#
#     return jsonify({"report_id": report.data[0]["id"], "findings_count": len(findings)})
