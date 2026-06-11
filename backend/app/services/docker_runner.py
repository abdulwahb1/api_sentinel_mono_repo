"""
Test-case executor for API Sentinel.

Takes scored endpoints that already carry CodeT5+ generated `test_cases`
(see app.routes.scan._generate_test_cases) and turns each case into an
actual HTTP request against the target API. Returns a flat list of raw
per-case findings for app.services.classifier.

Why not Docker (yet):
    Each `_execute()` call is pure (no shared state, no module-level
    mutation) which means it can be wrapped in a container per-case or
    per-endpoint at any time without changing the upstream pipeline.
    Starting in-process keeps the iteration loop tight. To containerise
    later, replace `_execute()` with a subprocess.run(["docker", "run", ...])
    that invokes the same translator inside a sentinel/runner image.
"""
from __future__ import annotations

import json
import logging
import os
import re
import shutil
import subprocess
import time
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import urlparse, urlunparse

import httpx

from app.services.rate_limit import burst_response_summary_text, parse_burst_size


logger = logging.getLogger(__name__)
log = logging.getLogger("app.runner")


_TIMEOUT_S = 8.0
_MAX_RESPONSE_BYTES = 16 * 1024
_LOG_BODY_PREVIEW = 120


def _redact_headers(headers: Dict[str, str]) -> Dict[str, str]:
    """Mask the Authorization header value for safe logging."""
    out = dict(headers)
    if "Authorization" in out:
        v = out["Authorization"]
        if isinstance(v, str) and len(v) > 16:
            out["Authorization"] = v[:7] + "***" + v[-4:]
    return out


def _short(s: Any, limit: int = _LOG_BODY_PREVIEW) -> str:
    text = str(s).replace("\n", " ")
    return text if len(text) <= limit else text[:limit] + f"…(+{len(text)-limit})"


_DIRECTIVE_RE = re.compile(r"^\s*\(([^)]+)\)\s*$")
_NO_TOKEN_HINTS = ("no token", "no auth", "remove auth", "without auth")
_BOLA_HINTS = ("change id", "another user", "different id", "other user", "swap id")


# ── small helpers ───────────────────────────────────────────────────────────


def _is_directive(payload: str) -> bool:
    return bool(_DIRECTIVE_RE.match(payload or ""))


def _directive_text(payload: str) -> str:
    m = _DIRECTIVE_RE.match(payload or "")
    return m.group(1).strip().lower() if m else ""


def _try_parse_json(payload: str) -> Optional[Any]:
    try:
        return json.loads(payload)
    except Exception:
        return None


def _truncate(body: Any, limit: int = _MAX_RESPONSE_BYTES) -> str:
    if isinstance(body, bytes):
        try:
            text = body.decode("utf-8", errors="replace")
        except Exception:
            text = body.hex()
    else:
        text = str(body)
    if len(text) <= limit:
        return text
    return text[:limit] + f"... [truncated, total={len(text)}B]"


def _baseline_body() -> Dict[str, Any]:
    """A minimal placeholder JSON body. We don't have schema-typed example
    values here, so we send something that *looks* like a typical login /
    user-mutation body so MASS_ASSIGNMENT fragments have somewhere to merge."""
    return {"username": "user1", "password": "pass1"}


# ── path / query / header / body translation ────────────────────────────────


def _substitute_path_params(
    path: str,
    path_params: List[str],
    replacement: str,
) -> str:
    out = path
    for name in path_params:
        out = out.replace("{" + name + "}", replacement)
    return re.sub(r"\{[^}]+\}", replacement, out)


def _build_url(base_url: str, endpoint: Dict[str, Any], path_override: Optional[str]) -> str:
    raw_path = path_override if path_override is not None else endpoint.get("path", "/")
    final_path = _substitute_path_params(raw_path, endpoint.get("path_params") or [], "1")
    if not final_path.startswith("/"):
        final_path = "/" + final_path
    return base_url.rstrip("/") + final_path


def _apply_body(payload: str) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
    """Return (json_body, raw_text_body); exactly one is non-None."""
    if _is_directive(payload):
        return _baseline_body(), None

    parsed = _try_parse_json(payload)
    if isinstance(parsed, dict):
        merged = _baseline_body()
        merged.update(parsed)
        return merged, None
    if isinstance(parsed, list):
        return None, json.dumps(parsed)

    body = _baseline_body()
    body["username"] = payload
    return body, None


def _apply_query(payload: str, endpoint: Dict[str, Any]) -> Dict[str, str]:
    qs_name = (endpoint.get("query_params") or ["q"])[0]
    if _is_directive(payload):
        return {qs_name: "1"}
    return {qs_name: payload}


def _apply_header(payload: str, headers: Dict[str, str]) -> Dict[str, str]:
    headers = dict(headers)
    if _is_directive(payload):
        directive = _directive_text(payload)
        if any(h in directive for h in _NO_TOKEN_HINTS):
            headers.pop("Authorization", None)
        return headers
    headers["Authorization"] = payload.strip()
    return headers


def _apply_path(payload: str, endpoint: Dict[str, Any]) -> str:
    path = endpoint.get("path", "/")
    if _is_directive(payload):
        directive = _directive_text(payload)
        if any(h in directive for h in _BOLA_HINTS):
            return _substitute_path_params(path, endpoint.get("path_params") or [], "2")
        return _substitute_path_params(path, endpoint.get("path_params") or [], "1")
    if endpoint.get("path_params"):
        return _substitute_path_params(path, endpoint.get("path_params") or [], payload.strip())
    return path.rstrip("/") + "/" + payload.strip().lstrip("/")


# ── core executor ───────────────────────────────────────────────────────────


def _build_request(
    case: Dict[str, str],
    endpoint: Dict[str, Any],
    auth: Optional[Dict[str, Any]],
) -> Dict[str, Any]:
    headers: Dict[str, str] = {"User-Agent": "api-sentinel/0.1"}
    if auth and auth.get("token"):
        headers["Authorization"] = f"Bearer {auth['token']}"

    point = (case.get("injection_point") or "").lower()
    payload = case.get("payload") or ""

    path_override: Optional[str] = None
    json_body: Optional[Dict[str, Any]] = None
    text_body: Optional[str] = None
    params: Dict[str, str] = {}

    if point == "body":
        json_body, text_body = _apply_body(payload)
    elif point == "query":
        params = _apply_query(payload, endpoint)
    elif point == "header":
        headers = _apply_header(payload, headers)
    elif point == "path":
        path_override = _apply_path(payload, endpoint)
    # else: unknown injection_point -> fire vanilla request, classifier flags it

    return {
        "method": (endpoint.get("method") or "GET").upper(),
        "url": _build_url(endpoint.get("base_url") or "", endpoint, path_override),
        "headers": headers,
        "params": params,
        "json": json_body,
        "data": text_body,
    }


def _docker_executor_enabled() -> bool:
    return os.getenv("DOCKER_EXECUTOR", "false").strip().lower() in ("1", "true", "yes")


def _docker_available() -> bool:
    if not shutil.which("docker"):
        return False
    try:
        proc = subprocess.run(
            ["docker", "info"],
            capture_output=True,
            timeout=5,
            check=False,
        )
        return proc.returncode == 0
    except Exception:
        return False


def _rewrite_url_for_docker(url: str) -> str:
    parsed = urlparse(url)
    host = parsed.hostname or ""
    if host not in ("localhost", "127.0.0.1", "::1"):
        return url
    replacement = "host.docker.internal"
    netloc = parsed.netloc.replace(host, replacement, 1)
    return urlunparse(parsed._replace(netloc=netloc))


def _execute_via_docker(req: Dict[str, Any], tag: str = "") -> Dict[str, Any]:
    """Run a single HTTP request via curl inside a disposable container."""
    url = _rewrite_url_for_docker(req["url"])
    cmd = [
        "docker",
        "run",
        "--rm",
        "--add-host=host.docker.internal:host-gateway",
        "curlimages/curl:8.5.0",
        "-sS",
        "-w",
        "\n%{http_code}",
        "-X",
        req["method"],
        "--max-time",
        str(int(_TIMEOUT_S)),
    ]

    for key, value in (req.get("headers") or {}).items():
        cmd.extend(["-H", f"{key}: {value}"])

    if req.get("params"):
        from urllib.parse import urlencode

        sep = "&" if "?" in url else "?"
        url = f"{url}{sep}{urlencode(req['params'])}"

    if req.get("json") is not None:
        body = json.dumps(req["json"])
        cmd.extend(["-H", "Content-Type: application/json", "-d", body])
    elif req.get("data") is not None:
        cmd.extend(["-d", str(req["data"])])

    cmd.append(url)

    safe_headers = _redact_headers(req["headers"])
    log.info("%s → docker %s %s headers=%s", tag, req["method"], url, safe_headers)

    t0 = time.perf_counter()
    try:
        proc = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=_TIMEOUT_S + 15,
            check=False,
        )
        elapsed_ms = int((time.perf_counter() - t0) * 1000)
        if proc.returncode != 0:
            err = (proc.stderr or proc.stdout or "docker curl failed").strip()
            log.warning("%s ← DOCKER ERROR: %s", tag, _short(err))
            return {
                "status_code": 0,
                "response_body": "",
                "response_headers": {},
                "elapsed_ms": elapsed_ms,
                "error": err[:500],
            }

        output = proc.stdout or ""
        if "\n" in output:
            body_text, status_raw = output.rsplit("\n", 1)
            status_code = int(status_raw.strip() or "0")
        else:
            body_text = output
            status_code = 0

        body_text = _truncate(body_text)
        log.info("%s ← %d in %dms (docker) body=%s", tag, status_code, elapsed_ms, _short(body_text))
        return {
            "status_code": status_code,
            "response_body": body_text,
            "response_headers": {},
            "elapsed_ms": elapsed_ms,
            "error": None,
        }
    except subprocess.TimeoutExpired:
        elapsed_ms = int((time.perf_counter() - t0) * 1000)
        log.warning("%s ← DOCKER TIMEOUT", tag)
        return {
            "status_code": 0,
            "response_body": "",
            "response_headers": {},
            "elapsed_ms": elapsed_ms,
            "error": f"docker timeout after {_TIMEOUT_S}s",
        }
    except Exception as exc:
        elapsed_ms = int((time.perf_counter() - t0) * 1000)
        log.warning("%s ← DOCKER ERROR %s", tag, exc)
        return {
            "status_code": 0,
            "response_body": "",
            "response_headers": {},
            "elapsed_ms": elapsed_ms,
            "error": str(exc),
        }


def _execute(req: Dict[str, Any], client: httpx.Client, tag: str = "") -> Dict[str, Any]:
    if _docker_executor_enabled() and _docker_available():
        return _execute_via_docker(req, tag=tag)
    """Fire a single HTTP request and log what went in / what came back.
    `tag` is a short identifier like "e0.c3" used to correlate request and
    response in the scan log."""
    safe_headers = _redact_headers(req["headers"])
    body_for_log: Any = req["json"] if req["json"] is not None else req["data"]
    log.info(
        "%s → %s %s  headers=%s params=%s body=%s",
        tag,
        req["method"], req["url"],
        safe_headers,
        req["params"] or {},
        _short(body_for_log) if body_for_log else "<none>",
    )

    t0 = time.perf_counter()
    try:
        resp = client.request(
            method=req["method"],
            url=req["url"],
            headers=req["headers"],
            params=req["params"] or None,
            json=req["json"],
            content=req["data"],
        )
        elapsed_ms = int((time.perf_counter() - t0) * 1000)
        body_text = _truncate(resp.content)
        log.info("%s ← %d in %dms  body=%s", tag, resp.status_code, elapsed_ms, _short(body_text))
        return {
            "status_code": resp.status_code,
            "response_body": body_text,
            "response_headers": dict(resp.headers),
            "elapsed_ms": elapsed_ms,
            "error": None,
        }
    except httpx.TimeoutException:
        elapsed_ms = int((time.perf_counter() - t0) * 1000)
        log.warning("%s ← TIMEOUT after %.1fs", tag, _TIMEOUT_S)
        return {
            "status_code": 0,
            "response_body": "",
            "response_headers": {},
            "elapsed_ms": elapsed_ms,
            "error": f"timeout after {_TIMEOUT_S}s",
        }
    except httpx.HTTPError as exc:
        elapsed_ms = int((time.perf_counter() - t0) * 1000)
        log.warning("%s ← ERROR %s: %s", tag, exc.__class__.__name__, exc)
        return {
            "status_code": 0,
            "response_body": "",
            "response_headers": {},
            "elapsed_ms": elapsed_ms,
            "error": f"{exc.__class__.__name__}: {exc}",
        }


def _execute_burst(
    req: Dict[str, Any],
    client: httpx.Client,
    *,
    count: int,
    tag: str = "",
) -> Dict[str, Any]:
    from app.services.rate_limit import summarize_burst_responses

    log.info("%s → BURST %dx %s %s", tag, count, req["method"], req["url"])
    responses: List[Dict[str, Any]] = []
    t0 = time.perf_counter()

    for i in range(count):
        res = _execute(req, client, tag=f"{tag}[{i + 1}/{count}]")
        responses.append(res)

    stats = summarize_burst_responses(responses)
    elapsed_ms = int((time.perf_counter() - t0) * 1000)
    summary_text = burst_response_summary_text(stats)

    last_ok = next(
        (r for r in reversed(responses) if not r.get("error") and r.get("status_code")),
        responses[-1] if responses else {},
    )
    display_status = int(last_ok.get("status_code") or 0)
    if stats.get("rate_limited"):
        display_status = 429

    log.info(
        "%s ← BURST done in %dms  success=%s rate_limited=%s errors=%s",
        tag,
        elapsed_ms,
        stats.get("success"),
        stats.get("rate_limited"),
        stats.get("errors"),
    )

    return {
        "status_code": display_status,
        "response_body": summary_text,
        "response_headers": last_ok.get("response_headers") or {},
        "elapsed_ms": elapsed_ms,
        "error": None,
        "burst_stats": stats,
    }


def run_security_tests(
    *,
    endpoints: List[Dict[str, Any]],
    risks: Dict[str, Any],
    auth: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Execute every `test_case` attached to every endpoint. Returns raw
    per-case findings (status_code, response_body, elapsed_ms, error, ...)
    for the classifier to label."""
    findings: List[Dict[str, Any]] = []
    errors: List[str] = []

    total_cases = sum(len(ep.get("test_cases") or []) for ep in endpoints if isinstance(ep, dict))
    log.info(
        "executing %d cases across %d endpoints (timeout=%.1fs per request)",
        total_cases, len(endpoints), _TIMEOUT_S,
    )

    use_docker = _docker_executor_enabled() and _docker_available()
    if use_docker:
        log.info("DOCKER_EXECUTOR enabled — requests run via curlimages/curl container")
    elif _docker_executor_enabled():
        log.warning("DOCKER_EXECUTOR enabled but docker unavailable — using in-process httpx")

    with httpx.Client(timeout=_TIMEOUT_S, follow_redirects=False, verify=False) as client:
        for ep_index, ep in enumerate(endpoints):
            if not isinstance(ep, dict):
                continue
            base_url = (ep.get("base_url") or "").strip()
            if not base_url:
                log.warning("e%d: skipping (missing base_url): %s %s",
                            ep_index, ep.get("method"), ep.get("path"))
                errors.append(f"{ep.get('method')} {ep.get('path')}: missing base_url")
                continue

            ep_label = f"{ep.get('method')} {ep.get('path')}"
            risk_level = ep.get("risk")

            for case_index, case in enumerate(ep.get("test_cases") or []):
                if not isinstance(case, dict):
                    continue
                tag = f"e{ep_index}.c{case_index}"
                req = _build_request(case, ep, auth)
                attack_type = str(case.get("attack_type") or "").upper()
                if attack_type == "RATE_LIMITING":
                    burst_count = parse_burst_size(case.get("payload"))
                    res = _execute_burst(req, client, count=burst_count, tag=tag)
                else:
                    res = _execute(req, client, tag=tag)

                req_body_for_log: Any
                if req["json"] is not None:
                    req_body_for_log = req["json"]
                else:
                    req_body_for_log = req["data"]

                findings.append({
                    "endpoint": ep_label,
                    "risk_level": risk_level,
                    "attack_type": case.get("attack_type"),
                    "injection_point": case.get("injection_point"),
                    "payload": case.get("payload"),
                    "request": {
                        "method": req["method"],
                        "url": req["url"],
                        "headers": req["headers"],
                        "params": req["params"],
                        "body": req_body_for_log,
                    },
                    **res,
                })

    return {
        "status": "ok",
        "findings": findings,
        "meta": {
            "endpoints_total": len(endpoints),
            "cases_executed": len(findings),
            "errors": errors,
            "risk_counts": risks.get("counts", {}),
            "auth_configured": bool(auth and auth.get("token")),
        },
    }
