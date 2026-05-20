from __future__ import annotations

import logging
import os
from pathlib import Path
from dotenv import load_dotenv

logger = logging.getLogger("doctor-agent.config")

_AGENT_DIR = Path(__file__).resolve().parent
_GATEWAY_ENV_PATH = _AGENT_DIR.parent / ".env"
_EXPLICIT_AGENT_ENV_PATH = os.getenv("DOCTOR_AGENT_ENV_FILE", "").strip()

# Deterministic env loading:
# - The scheduling agent uses python_ai_gateway/.env as its normal single
#   source of truth.
# - python_ai_gateway/doctor_agent/.env is intentionally not auto-discovered,
#   because it is an optional isolated-demo file and can drift from OdontoX.
# - Real process env still wins over .env values for deployment safety.
if _GATEWAY_ENV_PATH.exists():
    load_dotenv(dotenv_path=_GATEWAY_ENV_PATH, override=False)

if _EXPLICIT_AGENT_ENV_PATH:
    load_dotenv(dotenv_path=_EXPLICIT_AGENT_ENV_PATH, override=False)
    logger.warning(
        "Loaded explicit doctor-agent env file for isolated/demo use: %s",
        _EXPLICIT_AGENT_ENV_PATH,
    )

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
DATA_SOURCE = "mysql_readthrough" if AGENT_USE_MYSQL_READTHROUGH else "postgres"


def get_runtime_diagnostics() -> dict:
    return {
        "mysql_readthrough_enabled": AGENT_USE_MYSQL_READTHROUGH,
        "mysql_url_configured": bool(MYSQL_URL),
        "data_source": DATA_SOURCE,
        "booking_via_agent_enabled": BOOKING_VIA_AGENT_ENABLED,
        "internal_auth_token_configured": bool(INTERNAL_AUTH_TOKEN),
    }


def validate() -> None:
    """Validate agent runtime configuration. Raises on hard misconfiguration."""
    errors: list[str] = []

    if BOOKING_VIA_AGENT_ENABLED:
        # The agent will POST to OdontoX /api/internal/ai-bookings with
        # X-Internal-Auth. Both pieces must be configured.
        if not INTERNAL_AUTH_TOKEN:
            errors.append(
                "BOOKING_VIA_AGENT_ENABLED=true but INTERNAL_AUTH_TOKEN is empty "
                "(agent cannot authenticate booking callback)"
            )
        if not ODONTOX_INTERNAL_URL:
            errors.append(
                "BOOKING_VIA_AGENT_ENABLED=true but ODONTOX_INTERNAL_URL is empty"
            )

    if AGENT_USE_MYSQL_READTHROUGH and not MYSQL_URL:
        errors.append(
            "AGENT_USE_MYSQL_READTHROUGH=true but MYSQL_URL is empty"
        )

    if errors:
        message = "Doctor-agent misconfiguration:\n  - " + "\n  - ".join(errors)
        raise RuntimeError(message)

    logger.info(
        "Doctor-agent config: data_source=%s, mysql_readthrough_enabled=%s, "
        "mysql_url_configured=%s, booking_via_agent=%s, internal_auth_token_set=%s",
        DATA_SOURCE,
        AGENT_USE_MYSQL_READTHROUGH,
        bool(MYSQL_URL),
        BOOKING_VIA_AGENT_ENABLED,
        bool(INTERNAL_AUTH_TOKEN),
    )


validate()
