"""
Service layer for parsing, scoring, and executing scans.
"""
from __future__ import annotations

from typing import TYPE_CHECKING, Optional

from flask import current_app

if TYPE_CHECKING:
    from app.services.test_case_generator import TestCaseGenerator


def get_generator() -> "Optional[TestCaseGenerator]":
    """Return the singleton CodeT5+ generator loaded at app startup, or None
    if it failed to load (e.g. model dir missing, torch not installed).

    Callers must handle the None case so the scan pipeline keeps working in
    dev environments without the model checkpoint.
    """
    extensions = getattr(current_app, "extensions", {}) or {}
    return extensions.get("test_case_generator")
