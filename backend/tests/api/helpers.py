"""Constants and helpers shared by the API tests (fixtures live in conftest.py)."""

from typing import Any

DEMO_PASSWORD = "demo1234"


def pensioner_body(**overrides: Any) -> dict[str, Any]:
    """A valid POST/PUT body. consent_given is False, so volunteers may send it."""
    return {
        "full_name": "Нов Човек",
        "address": "ул. Нова 2",
        "city": "Варна",
        "phone": "052 000 999",
        "help_reasons": ["shopping"],
        "schedule": [{"day": "fri", "start": "09:00", "end": "11:00"}],
        "notes": "Бележка",
        "consent_given": False,
        **overrides,
    }
