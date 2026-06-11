import os
from dataclasses import dataclass

from dotenv import load_dotenv


@dataclass(frozen=True)
class Settings:
    secret_key: str
    supabase_url: str
    supabase_key: str
    supabase_jwt_secret: str
    mongodb_uri: str
    mongodb_db_name: str = "api_sentinel"
    mongodb_swagger_collection: str = "swagger_files"
    mongodb_reports_collection: str = "reports"
    uploads_table: str = "uploads"
    report_index_table: str = "report_index"
    model_dir: str = "models/codet5p-apisentinel"


def load_settings() -> Settings:
    load_dotenv()

    secret_key = os.getenv("SECRET_KEY", "dev-secret-key")
    supabase_url = os.getenv("SUPABASE_URL", "").strip()
    supabase_key = os.getenv("SUPABASE_KEY", "").strip()
    supabase_jwt_secret = os.getenv("SUPABASE_JWT_SECRET", "").strip()
    uploads_table = os.getenv("SUPABASE_UPLOADS_TABLE", "uploads").strip() or "uploads"
    report_index_table = (
        os.getenv("SUPABASE_REPORT_INDEX_TABLE", "report_index").strip() or "report_index"
    )
    mongodb_uri = os.getenv("MONGODB_URI", "").strip()
    mongodb_db_name = os.getenv("MONGODB_DB_NAME", "api_sentinel").strip() or "api_sentinel"
    mongodb_swagger_collection = (
        os.getenv("MONGODB_SWAGGER_COLLECTION", "swagger_files").strip() or "swagger_files"
    )
    mongodb_reports_collection = (
        os.getenv("MONGODB_REPORTS_COLLECTION", "reports").strip() or "reports"
    )
    model_dir = os.getenv("MODEL_DIR", "models/codet5p-apisentinel").strip() or "models/codet5p-apisentinel"

    return Settings(
        secret_key=secret_key,
        supabase_url=supabase_url,
        supabase_key=supabase_key,
        supabase_jwt_secret=supabase_jwt_secret,
        mongodb_uri=mongodb_uri,
        mongodb_db_name=mongodb_db_name,
        mongodb_swagger_collection=mongodb_swagger_collection,
        mongodb_reports_collection=mongodb_reports_collection,
        uploads_table=uploads_table,
        report_index_table=report_index_table,
        model_dir=model_dir,
    )
