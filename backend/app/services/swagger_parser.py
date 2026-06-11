from __future__ import annotations

import re
from urllib.parse import urlparse
from typing import Any, Dict, List, Optional

# Demo targets (VAmPI, Juice Shop): only these verbs are used for the pipeline.
_METHODS = ("get", "post", "put", "patch", "delete")

_PATH_PARAM_BRACES = re.compile(r"\{([^}]+)\}")


def _base_url(doc: Dict[str, Any]) -> str:
    # OpenAPI 3.x: prefer first server URL if present.
    servers = doc.get("servers")
    if isinstance(servers, list):
        for server in servers:
            if not isinstance(server, dict):
                continue
            url = server.get("url")
            if not isinstance(url, str) or not url.strip():
                continue
            parsed = urlparse(url.strip())
            # Absolute URL.
            if parsed.scheme and parsed.netloc:
                return url.strip().rstrip("/") or url.strip()
            # Relative server URL.
            path = parsed.path or "/"
            if not path.startswith("/"):
                path = "/" + path
            return f"http://localhost{path}".rstrip("/")

    # Swagger 2.0 fallback.
    schemes = doc.get("schemes")
    scheme = "http"
    if isinstance(schemes, list) and schemes and isinstance(schemes[0], str):
        scheme = schemes[0]
    host = doc.get("host")
    if not isinstance(host, str) or not host.strip():
        host = "localhost"
    base_path = doc.get("basePath")
    if not isinstance(base_path, str) or not base_path:
        base_path = "/"
    if not base_path.startswith("/"):
        base_path = "/" + base_path
    return f"{scheme}://{host}{base_path}".rstrip("/")


def _auth_required(doc: Dict[str, Any], op: Dict[str, Any]) -> bool:
    if "security" in op:
        sec = op.get("security")
        if not isinstance(sec, list):
            return False
        return len(sec) > 0
    sec = doc.get("security")
    if not isinstance(sec, list):
        return False
    return len(sec) > 0


def _operation_parameters(op: Dict[str, Any]) -> List[Dict[str, Any]]:
    raw = op.get("parameters")
    if not isinstance(raw, list):
        return []
    out: List[Dict[str, Any]] = []
    for p in raw:
        if isinstance(p, dict) and "$ref" not in p:
            out.append(p)
    return out


def _path_params_from_path(path: str, params: List[Dict[str, Any]]) -> List[str]:
    names: List[str] = []
    seen: set[str] = set()
    for m in _PATH_PARAM_BRACES.finditer(path):
        n = m.group(1)
        if n not in seen:
            seen.add(n)
            names.append(n)
    for p in params:
        if p.get("in") == "path" and isinstance(p.get("name"), str):
            n = p["name"]
            if n not in seen:
                seen.add(n)
                names.append(n)
    return names


def _query_param_names(params: List[Dict[str, Any]]) -> List[str]:
    names: List[str] = []
    seen: set[str] = set()
    for p in params:
        if p.get("in") == "query" and isinstance(p.get("name"), str):
            n = p["name"]
            if n not in seen:
                seen.add(n)
                names.append(n)
    return names


def _consumes_json(consumes: Any) -> bool:
    if not isinstance(consumes, list):
        return False
    return any(isinstance(c, str) and "json" in c.lower() for c in consumes)


def _has_json_body(
    op: Dict[str, Any],
    params: List[Dict[str, Any]],
    *,
    method: str = "",
    doc_consumes: Optional[List[str]] = None,
) -> bool:
    if any(p.get("in") == "body" for p in params):
        return True

    request_body = op.get("requestBody")
    if isinstance(request_body, dict):
        content = request_body.get("content")
        if isinstance(content, dict):
            for media_type in content.keys():
                if isinstance(media_type, str) and "json" in media_type.lower():
                    return True

    if method.lower() in ("post", "put", "patch"):
        if _consumes_json(op.get("consumes")) or _consumes_json(doc_consumes):
            return True
    return False


def _merge_parameters(*param_lists: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    merged: List[Dict[str, Any]] = []
    seen: set[tuple[str, str]] = set()
    for params in param_lists:
        for p in params:
            if not isinstance(p, dict):
                continue
            key = (str(p.get("in") or ""), str(p.get("name") or ""))
            if key in seen:
                continue
            seen.add(key)
            merged.append(p)
    return merged


def _path_level_parameters(path_item: Dict[str, Any]) -> List[Dict[str, Any]]:
    raw = path_item.get("parameters")
    if not isinstance(raw, list):
        return []
    return [p for p in raw if isinstance(p, dict) and "$ref" not in p]


def _extract_paths(doc: Dict[str, Any]) -> Dict[str, Any]:
    paths = doc.get("paths")
    return paths if isinstance(paths, dict) else {}


def _is_postman_collection(doc: Dict[str, Any]) -> bool:
    info = doc.get("info")
    if not isinstance(info, dict):
        return False
    schema = info.get("schema")
    return isinstance(schema, str) and "schema.getpostman.com" in schema


def _postman_base_url(doc: Dict[str, Any]) -> str:
    variables = doc.get("variable")
    if isinstance(variables, list):
        for var in variables:
            if not isinstance(var, dict):
                continue
            key = var.get("key")
            value = var.get("value")
            if key == "baseUrl" and isinstance(value, str) and value.strip():
                return value.strip().rstrip("/")
    return "http://localhost"


def _normalize_postman_path(url_obj: Dict[str, Any]) -> str:
    path = url_obj.get("path")
    if isinstance(path, list) and path:
        parts: List[str] = []
        for p in path:
            if not isinstance(p, str):
                continue
            token = p.strip()
            if not token:
                continue
            if token.startswith(":"):
                token = "{" + token[1:] + "}"
            parts.append(token)
        if parts:
            return "/" + "/".join(parts)

    raw = url_obj.get("raw")
    if isinstance(raw, str) and raw.strip():
        raw_path = raw.split("://", 1)[-1]
        if "/" in raw_path:
            raw_path = "/" + raw_path.split("/", 1)[1]
        else:
            raw_path = "/"
        raw_path = raw_path.split("?", 1)[0]
        parts = [p for p in raw_path.split("/") if p]
        normalized = []
        for p in parts:
            if p.startswith(":"):
                normalized.append("{" + p[1:] + "}")
            else:
                normalized.append(p)
        return "/" + "/".join(normalized) if normalized else "/"

    return "/"


def _postman_query_params(url_obj: Dict[str, Any]) -> List[str]:
    raw_query = url_obj.get("query")
    if not isinstance(raw_query, list):
        return []
    names: List[str] = []
    seen: set[str] = set()
    for item in raw_query:
        if not isinstance(item, dict):
            continue
        key = item.get("key")
        if isinstance(key, str) and key and key not in seen:
            seen.add(key)
            names.append(key)
    return names


def _postman_has_json_body(request_obj: Dict[str, Any]) -> bool:
    body = request_obj.get("body")
    if isinstance(body, dict):
        mode = body.get("mode")
        if mode == "raw":
            options = body.get("options")
            if isinstance(options, dict):
                raw_opts = options.get("raw")
                if isinstance(raw_opts, dict):
                    lang = raw_opts.get("language")
                    if isinstance(lang, str) and "json" in lang.lower():
                        return True

    headers = request_obj.get("header")
    if isinstance(headers, list):
        for h in headers:
            if not isinstance(h, dict):
                continue
            key = h.get("key")
            value = h.get("value")
            if (
                isinstance(key, str)
                and isinstance(value, str)
                and key.lower() == "content-type"
                and "json" in value.lower()
            ):
                return True
    return False


def _postman_auth_required(request_obj: Dict[str, Any]) -> bool:
    auth = request_obj.get("auth")
    if isinstance(auth, dict) and auth:
        return True
    headers = request_obj.get("header")
    if isinstance(headers, list):
        for h in headers:
            if not isinstance(h, dict):
                continue
            key = h.get("key")
            if isinstance(key, str) and key.lower() == "authorization":
                return True
    return False


def _collect_postman_items(items: List[Any], out: List[Dict[str, Any]]) -> None:
    for item in items:
        if not isinstance(item, dict):
            continue
        nested = item.get("item")
        if isinstance(nested, list):
            _collect_postman_items(nested, out)
        request_obj = item.get("request")
        if isinstance(request_obj, dict):
            out.append(request_obj)


def _parse_postman_collection(doc: Dict[str, Any]) -> List[Dict[str, Any]]:
    base_url = _postman_base_url(doc)
    item_tree = doc.get("item")
    if not isinstance(item_tree, list):
        return []

    requests: List[Dict[str, Any]] = []
    _collect_postman_items(item_tree, requests)

    endpoints: List[Dict[str, Any]] = []
    for req in requests:
        method = req.get("method")
        url_obj = req.get("url")
        if not isinstance(method, str) or method.lower() not in _METHODS:
            continue
        if not isinstance(url_obj, dict):
            continue
        path = _normalize_postman_path(url_obj)
        query_params = _postman_query_params(url_obj)
        endpoints.append(
            {
                "method": method.upper(),
                "path": path,
                "auth_required": _postman_auth_required(req),
                "base_url": base_url,
                "path_params": _path_params_from_path(path, []),
                "query_params": query_params,
                "has_body": _postman_has_json_body(req),
            }
        )
    return endpoints


def parse_openapi(doc: Dict[str, Any]) -> List[Dict[str, Any]]:
    """
    Parse Swagger 2.0, OpenAPI 3.x, and Postman Collection v2.x JSON.
    Supports `host/basePath/schemes` (Swagger 2.0) and `servers` (OpenAPI 3.x).

    Each item: method, path, auth_required, base_url, path_params, query_params, has_body.
    """
    if _is_postman_collection(doc):
        endpoints = _parse_postman_collection(doc)
        endpoints.sort(key=lambda e: (e["path"], e["method"]))
        return endpoints

    paths = _extract_paths(doc)
    base_url = _base_url(doc)
    doc_consumes = doc.get("consumes") if isinstance(doc.get("consumes"), list) else None
    endpoints: List[Dict[str, Any]] = []

    for path, path_item in paths.items():
        if not isinstance(path, str) or not isinstance(path_item, dict):
            continue
        path_params = _path_level_parameters(path_item)
        for method, spec in path_item.items():
            if not isinstance(method, str) or method.lower() not in _METHODS:
                continue
            if not isinstance(spec, dict):
                spec = {}
            params = _merge_parameters(path_params, _operation_parameters(spec))
            has_body = _has_json_body(
                spec,
                params,
                method=method,
                doc_consumes=doc_consumes,
            )
            endpoints.append(
                {
                    "method": method.upper(),
                    "path": path,
                    "auth_required": _auth_required(doc, spec),
                    "base_url": base_url,
                    "path_params": _path_params_from_path(path, params),
                    "query_params": _query_param_names(params),
                    "has_body": has_body,
                }
            )

    endpoints.sort(key=lambda e: (e["path"], e["method"]))
    return endpoints
