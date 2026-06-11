import os
from dataclasses import dataclass

from dotenv import load_dotenv


@dataclass(frozen=True)
class Settings:
    secret_key: str
    supabase_url: str
    supabase_key: str
    uploads_table: str = "uploads"
    reports_table: str = "reports"
    model_dir: str = "models/codet5p-apisentinel"


def load_settings() -> Settings:
    load_dotenv()

    secret_key = os.getenv("SECRET_KEY", "dev-secret-key")
    supabase_url = os.getenv("SUPABASE_URL", "").strip()
    supabase_key = os.getenv("SUPABASE_KEY", "").strip()
    uploads_table = os.getenv("SUPABASE_UPLOADS_TABLE", "uploads").strip() or "uploads"
    reports_table = os.getenv("SUPABASE_REPORTS_TABLE", "reports").strip() or "reports"
    model_dir = os.getenv("MODEL_DIR", "models/codet5p-apisentinel").strip() or "models/codet5p-apisentinel"

    return Settings(
        secret_key=secret_key,
        supabase_url=supabase_url,
        supabase_key=supabase_key,
        uploads_table=uploads_table,
        reports_table=reports_table,
        model_dir=model_dir,
    )
