from __future__ import annotations

from typing import Optional

from supabase import Client, create_client

from app.config import Settings


_client: Optional[Client] = None


def init_supabase(settings: Settings) -> Optional[Client]:
    global _client
    if not settings.supabase_url or not settings.supabase_key:
        _client = None
        return None
    _client = create_client(settings.supabase_url, settings.supabase_key)
    return _client


def get_supabase() -> Client:
    if _client is None:
        raise RuntimeError("Supabase client is not initialized. Check SUPABASE_URL/SUPABASE_KEY.")
    return _client
