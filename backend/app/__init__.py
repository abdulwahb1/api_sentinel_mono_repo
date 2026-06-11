from __future__ import annotations

import logging

from flask import Flask, jsonify
from flask_cors import CORS

from app.config import load_settings
from app.db import init_supabase
from app.routes.ci import ci_bp
from app.routes.env_profiles import env_bp
from app.routes.history import history_bp
from app.routes.inventory import inventory_bp
from app.routes.notifications_settings import notifications_bp
from app.routes.public_report import public_bp
from app.routes.report import report_bp
from app.routes.scan import scan_bp
from app.routes.suppressions import suppressions_bp
from app.routes.upload import upload_bp


# Configure ALL app loggers (scan/runner/classifier/generator) at INFO so
# the per-step "live" output shows up in the terminal where Flask is running.
# Werkzeug's request log uses its own handler and is unaffected.
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname).1s %(name)-12s | %(message)s",
    datefmt="%H:%M:%S",
)
# Quieter third-party loggers that would otherwise drown out our output.
logging.getLogger("httpx").setLevel(logging.WARNING)
logging.getLogger("httpcore").setLevel(logging.WARNING)
logging.getLogger("hpack").setLevel(logging.WARNING)
logging.getLogger("urllib3").setLevel(logging.WARNING)

logger = logging.getLogger(__name__)


def _load_test_case_generator(model_dir: str):
    """Load the fine-tuned CodeT5+ generator. Returns None on any failure
    (missing model dir, torch/transformers not installed, etc.) so the rest
    of the app can still serve traffic during dev."""
    try:
        from app.services.test_case_generator import TestCaseGenerator

        return TestCaseGenerator(model_dir=model_dir)
    except Exception as exc:
        logger.warning(
            "CodeT5+ test-case generator unavailable (%s); "
            "scans will fall back to rule-based test cases.",
            exc,
        )
        return None


def create_app() -> Flask:
    app = Flask(__name__)

    settings = load_settings()
    app.config["SECRET_KEY"] = settings.secret_key
    app.config["SETTINGS"] = settings

    CORS(app, resources={r"/api/*": {"origins": "*"}})
    init_supabase(settings)

    # Load the fine-tuned CodeT5+ generator ONCE at startup (~3-5 s cold,
    # ~700 MB RAM). Stashed on app.extensions so blueprints can read it via
    # current_app without re-loading the model per request.
    app.extensions = getattr(app, "extensions", {})
    app.extensions["test_case_generator"] = _load_test_case_generator(settings.model_dir)

    app.register_blueprint(upload_bp)
    app.register_blueprint(scan_bp)
    app.register_blueprint(ci_bp)
    app.register_blueprint(report_bp)
    app.register_blueprint(public_bp)
    app.register_blueprint(history_bp)
    app.register_blueprint(env_bp)
    app.register_blueprint(inventory_bp)
    app.register_blueprint(suppressions_bp)
    app.register_blueprint(notifications_bp)

    @app.get("/health")
    def health():
        return jsonify({"success": True, "data": {"status": "ok"}, "error": None}), 200

    @app.errorhandler(404)
    def not_found(_err):
        return jsonify({"success": False, "data": None, "error": "Not found"}), 404

    @app.errorhandler(500)
    def server_error(_err):
        return jsonify({"success": False, "data": None, "error": "Internal server error"}), 500

    return app
