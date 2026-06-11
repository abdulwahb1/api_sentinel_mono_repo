from __future__ import annotations

from functools import lru_cache, wraps
from typing import Any, Callable, Optional, TypeVar

import jwt
from flask import current_app, g, jsonify, request
from jwt import PyJWKClient


F = TypeVar("F", bound=Callable[..., Any])


def _json_response(
    success: bool,
    data: Any = None,
    error: Optional[str] = None,
    status: int = 200,
):
    return jsonify({"success": success, "data": data, "error": error}), status


def get_bearer_token() -> Optional[str]:
    header = request.headers.get("Authorization", "")
    if header.startswith("Bearer "):
        token = header[7:].strip()
        return token or None
    return None


@lru_cache(maxsize=4)
def _jwks_client(supabase_url: str) -> PyJWKClient:
    jwks_url = supabase_url.rstrip("/") + "/auth/v1/.well-known/jwks.json"
    return PyJWKClient(jwks_url, cache_keys=True)


def verify_token(token: str) -> str:
    settings = current_app.config["SETTINGS"]
    header = jwt.get_unverified_header(token)
    alg = str(header.get("alg") or "")

    if alg == "ES256":
        if not settings.supabase_url:
            raise RuntimeError("SUPABASE_URL is not configured")
        signing_key = _jwks_client(settings.supabase_url).get_signing_key_from_jwt(token)
        payload = jwt.decode(
            token,
            signing_key.key,
            algorithms=["ES256"],
            audience="authenticated",
        )
    elif alg == "HS256":
        secret = settings.supabase_jwt_secret
        if not secret:
            raise RuntimeError("SUPABASE_JWT_SECRET is not configured")
        payload = jwt.decode(
            token,
            secret,
            algorithms=["HS256"],
            audience="authenticated",
        )
    else:
        raise jwt.InvalidTokenError(f"Unsupported JWT algorithm: {alg}")

    user_id = payload.get("sub")
    if not user_id or not isinstance(user_id, str):
        raise jwt.InvalidTokenError("Token missing sub claim")
    return user_id


def require_auth(view: F) -> F:
    @wraps(view)
    def wrapped(*args: Any, **kwargs: Any):
        token = get_bearer_token()
        if not token:
            return _json_response(False, None, "Authentication required", 401)
        try:
            g.user_id = verify_token(token)
        except jwt.PyJWTError:
            return _json_response(False, None, "Invalid or expired token", 401)
        except RuntimeError as exc:
            return _json_response(False, None, str(exc), 500)
        return view(*args, **kwargs)

    return wrapped  # type: ignore[return-value]


def current_user_id() -> str:
    user_id = getattr(g, "user_id", None)
    if not user_id:
        raise RuntimeError("No authenticated user in request context")
    return str(user_id)
