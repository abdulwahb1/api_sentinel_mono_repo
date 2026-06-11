from __future__ import annotations

from typing import Optional

from pymongo import MongoClient
from pymongo.database import Database

from app.config import Settings


_client: Optional[MongoClient] = None
_db: Optional[Database] = None


def init_mongo(settings: Settings) -> Optional[Database]:
    global _client, _db
    if not settings.mongodb_uri:
        _client = None
        _db = None
        return None
    _client = MongoClient(settings.mongodb_uri)
    _db = _client[settings.mongodb_db_name]
    return _db


def get_mongo_db() -> Database:
    if _db is None:
        raise RuntimeError(
            "MongoDB is not initialized. Check MONGODB_URI and MONGODB_DB_NAME."
        )
    return _db


def close_mongo() -> None:
    global _client, _db
    if _client is not None:
        _client.close()
    _client = None
    _db = None
