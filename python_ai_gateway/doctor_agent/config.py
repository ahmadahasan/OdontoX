from __future__ import annotations

import os
from dotenv import load_dotenv

load_dotenv()

DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "postgresql+psycopg://postgres:postgres@localhost:5432/dental_agent_db",
)
MYSQL_URL = os.getenv("MYSQL_URL", "").strip()
OPENAI_MODEL = os.getenv("OPENAI_MODEL", "gpt-4o-mini")
DEFAULT_SLOT_MINUTES = 30
AGENT_USE_MYSQL_READTHROUGH = os.getenv("AGENT_USE_MYSQL_READTHROUGH", "false").lower() == "true"
BOOKING_VIA_AGENT_ENABLED = os.getenv("BOOKING_VIA_AGENT_ENABLED", "false").lower() == "true"
ODONTOX_INTERNAL_URL = os.getenv("ODONTOX_INTERNAL_URL", "http://127.0.0.1:5000/api/internal").rstrip("/")
INTERNAL_AUTH_TOKEN = os.getenv("INTERNAL_AUTH_TOKEN", "").strip()
