from __future__ import annotations

import logging
import os
from dotenv import load_dotenv

load_dotenv()

logger = logging.getLogger("doctor-agent.config")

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
        "Doctor-agent config: booking_via_agent=%s, mysql_readthrough=%s, "
        "internal_auth_token_set=%s",
        BOOKING_VIA_AGENT_ENABLED,
        AGENT_USE_MYSQL_READTHROUGH,
        bool(INTERNAL_AUTH_TOKEN),
    )


validate()
