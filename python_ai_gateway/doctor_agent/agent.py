from __future__ import annotations

import json
import os
from contextvars import ContextVar
from uuid import uuid4

import httpx
from langchain_core.tools import tool
from langchain_openai import ChatOpenAI
from langgraph.prebuilt import create_react_agent

from .config import (
    AGENT_USE_MYSQL_READTHROUGH,
    BOOKING_VIA_AGENT_ENABLED,
    INTERNAL_AUTH_TOKEN,
    ODONTOX_INTERNAL_URL,
    OPENAI_MODEL,
)
from .db import get_session
from .service import (
    get_doctor_availability,
    get_doctor_profile,
    get_patient_bookings,
    list_doctors,
    resolve_doctor_by_name,
)

if AGENT_USE_MYSQL_READTHROUGH:
    from .mysql_read import (
        get_doctor_availability_mysql,
        get_doctor_profile_mysql,
        get_patient_bookings_mysql,
        list_doctors_mysql,
        resolve_doctor_by_name_mysql,
    )

_booking_grant_token_var: ContextVar[str | None] = ContextVar("booking_grant_token", default=None)

_SYSTEM_PROMPT = """
You are a dental clinic scheduling assistant.
Rules:
1) Answer using only data returned from tools.
2) Do not invent doctors, clinics, schedules, or bookings.
3) If information is missing, ask the user for exact missing fields.
4) Support Arabic and English. Match user language.
5) When user asks to book, confirm doctor + date + time + patient phone + patient name.
6) After successful booking, clearly say booking is stored successfully.
""".strip()

_AGENT = None


def _dump(payload: dict) -> str:
    return json.dumps(payload, ensure_ascii=False)


@tool
def find_doctors(name_or_specialty: str = "") -> str:
    """Find doctors by name or specialty. Empty input returns all doctors."""
    if AGENT_USE_MYSQL_READTHROUGH:
        return _dump({"doctors": list_doctors_mysql(name_or_specialty or None)})
    with get_session() as session:
        return _dump({"doctors": list_doctors(session, name_or_specialty)})


@tool
def doctor_profile(doctor_name: str) -> str:
    """Get doctor biography, specialty, and weekly schedule with clinic details."""
    if AGENT_USE_MYSQL_READTHROUGH:
        doc = resolve_doctor_by_name_mysql(doctor_name)
        if doc is None:
            return _dump({"ok": False, "message": "Doctor not found"})
        payload = get_doctor_profile_mysql(doc["id"])
        return _dump({"ok": True, "doctor": payload})
    with get_session() as session:
        doctor = resolve_doctor_by_name(session, doctor_name)
        if doctor is None:
            return _dump({"ok": False, "message": "Doctor not found"})
        payload = get_doctor_profile(session, doctor.id)
        return _dump({"ok": True, "doctor": payload})


@tool
def doctor_availability(doctor_name: str, target_date: str) -> str:
    """Get available/booked half-hour slots for a doctor on date YYYY-MM-DD."""
    from datetime import date

    if AGENT_USE_MYSQL_READTHROUGH:
        doc = resolve_doctor_by_name_mysql(doctor_name)
        if doc is None:
            return _dump({"ok": False, "message": "Doctor not found"})
        try:
            parsed = date.fromisoformat(target_date)
        except ValueError:
            return _dump({"ok": False, "message": "Invalid date format. Use YYYY-MM-DD"})
        return _dump(get_doctor_availability_mysql(doc["id"], parsed))

    with get_session() as session:
        doctor = resolve_doctor_by_name(session, doctor_name)
        if doctor is None:
            return _dump({"ok": False, "message": "Doctor not found"})

        try:
            parsed = date.fromisoformat(target_date)
        except ValueError:
            return _dump({"ok": False, "message": "Invalid date format. Use YYYY-MM-DD"})

        return _dump(get_doctor_availability(session, doctor.id, parsed))


@tool
def patient_appointments(patient_phone: str) -> str:
    """Get all booked appointments for the patient phone number."""
    if AGENT_USE_MYSQL_READTHROUGH:
        return _dump(get_patient_bookings_mysql(patient_phone))
    with get_session() as session:
        return _dump(get_patient_bookings(session, patient_phone))


@tool
def create_appointment(
    doctor_name: str,
    patient_name: str,
    patient_phone: str,
    appointment_date: str,
    start_time: str,
) -> str:
    """Create an appointment using doctor name, patient info, date YYYY-MM-DD and time HH:MM."""
    from datetime import date

    try:
        date.fromisoformat(appointment_date)
    except ValueError:
        return _dump({"ok": False, "message": "Invalid date format. Use YYYY-MM-DD"})

    token = _booking_grant_token_var.get()
    if not token:
        return _dump({"ok": False, "message": "Booking is not available in this session."})

    if AGENT_USE_MYSQL_READTHROUGH:
        doctor = resolve_doctor_by_name_mysql(doctor_name)
        if doctor is None:
            return _dump({"ok": False, "message": "Doctor not found"})
        doctor_id = doctor["id"]
    else:
        with get_session() as session:
            doc = resolve_doctor_by_name(session, doctor_name)
            if doc is None:
                return _dump({"ok": False, "message": "Doctor not found"})
            doctor_id = doc.id

    headers = {"Content-Type": "application/json"}
    if INTERNAL_AUTH_TOKEN:
        headers["X-Internal-Auth"] = INTERNAL_AUTH_TOKEN

    payload = {
        "booking_grant_token": token,
        "dentist_id": doctor_id,
        "slot_date": appointment_date,
        "start_time": f"{start_time}:00" if len(start_time) == 5 else start_time,
    }

    try:
        resp = httpx.post(
            f"{ODONTOX_INTERNAL_URL}/ai-bookings",
            json=payload,
            headers=headers,
            timeout=10.0,
        )
    except httpx.RequestError:
        return _dump({"ok": False, "message": "Booking service temporarily unavailable."})

    if resp.status_code == 201:
        data = resp.json()
        return _dump({"ok": True, "message": "تم تخزين الموعد بنجاح", "appointment": data.get("data", data)})
    elif resp.status_code == 404:
        return _dump({"ok": False, "message": "No available slot matches the requested time."})
    elif resp.status_code == 409:
        return _dump({"ok": False, "message": "This slot is no longer available (already booked)."})
    elif resp.status_code == 401:
        return _dump({"ok": False, "message": "Booking authorization failed."})
    else:
        return _dump({"ok": False, "message": f"Booking failed (status {resp.status_code})."})


def get_agent_executor():
    global _AGENT
    if _AGENT is not None:
        return _AGENT

    if not os.getenv("OPENAI_API_KEY"):
        raise RuntimeError("OPENAI_API_KEY is required to run the LangGraph agent")

    model = ChatOpenAI(model=OPENAI_MODEL, temperature=0)
    tools = [
        find_doctors,
        doctor_profile,
        doctor_availability,
        patient_appointments,
    ]
    # create_appointment is only available when BOOKING_VIA_AGENT_ENABLED=true (P4c).
    # Restart required to change this — the agent is cached per process.
    if BOOKING_VIA_AGENT_ENABLED:
        tools.append(create_appointment)
    _AGENT = create_react_agent(model=model, tools=tools, prompt=_SYSTEM_PROMPT)
    return _AGENT


def run_agent_chat(
    message: str,
    patient_phone: str | None = None,
    patient_name: str | None = None,
    booking_grant_token: str | None = None,
) -> str:
    _booking_grant_token_var.set(booking_grant_token)
    executor = get_agent_executor()
    thread_id = patient_phone or str(uuid4())

    extra = []
    if patient_phone:
        extra.append(f"patient_phone={patient_phone}")
    if patient_name:
        extra.append(f"patient_name={patient_name}")

    final_message = message.strip()
    if extra:
        final_message += "\n\nContext: " + ", ".join(extra)

    result = executor.invoke(
        {"messages": [{"role": "user", "content": final_message}]},
        config={"configurable": {"thread_id": thread_id}},
    )

    messages = result.get("messages", [])
    if not messages:
        return "عذرًا، لم أتمكن من توليد رد حاليًا."

    last = messages[-1]
    content = getattr(last, "content", "")
    if isinstance(content, list):
        text_parts = [part.get("text", "") for part in content if isinstance(part, dict)]
        return "\n".join([p for p in text_parts if p]).strip() or "No response"

    return str(content).strip() or "No response"
