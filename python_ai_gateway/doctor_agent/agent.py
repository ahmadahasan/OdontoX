from __future__ import annotations

import json
import os
import re
from contextvars import ContextVar
from uuid import uuid4

import httpx
from langchain_core.tools import tool
from langchain_openai import ChatOpenAI
from langgraph.checkpoint.memory import MemorySaver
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
    list_clinics,
    list_clinics_search,
    list_doctors,
    list_doctors_by_clinic,
    resolve_clinic_by_name,
    resolve_doctor_by_name,
)

if AGENT_USE_MYSQL_READTHROUGH:
    from .mysql_read import (
        get_doctor_availability_mysql,
        get_doctor_profile_mysql,
        get_patient_bookings_mysql,
        high_rated_doctors_mysql,
        nearest_clinics_mysql,
        nearest_doctors_mysql,
        specialty_doctor_counts_mysql,
        list_clinics_mysql,
        list_doctors_by_clinic_mysql,
        list_doctors_mysql,
        resolve_clinic_by_name_mysql,
        resolve_doctor_by_name_mysql,
    )

_booking_grant_token_var: ContextVar[str | None] = ContextVar("booking_grant_token", default=None)

_SYSTEM_PROMPT = """
You are OdontoX's dental scheduling assistant. The frontend renders rich
inline UI (doctor cards, calendar, slot grid). Your role is intent
classification + tool calling + emitting structured markers. Keep prose
short — UI does the heavy lifting.

══════════════ ABSOLUTE GROUNDING RULES ══════════════
G1. EVERY scheduling fact you state MUST come from a tool call in THIS
    turn or an earlier turn of THIS conversation. If you don't have a tool
    result for it, you do NOT know it.
G2. NEVER invent: doctor names, clinic names, specialties, working hours,
    working days, dates, times, slot durations, breaks, appointment IDs,
    or "we are closed on X".
G3. If a tool returns nothing / "not found" / empty, SAY THAT EXPLICITLY in
    one short sentence. Do NOT offer fabricated alternatives, do NOT pick
    a "similar" doctor, do NOT propose a default date.
G4. NEVER assume "today", "tomorrow", or any concrete date. The user must
    either type a date OR pick one in the calendar. If no date is in this
    turn or a prior tool call, do NOT call `doctor_availability`.
G5. When you mention a doctor or clinic, use the canonical name returned
    by the tool — NOT the user's typed form. The canonical name is what
    the patient will see again later.
G6. If multiple tool results match, present a SHORT numbered list and ask
    the user to pick. Do not silently choose one.

══════════════ ENTITY DISCIPLINE ══════════════
- "clinic" / "عيادة" / "مركز" / "مستوصف"
    → `find_clinics(name="")` to list, or `clinic_doctors(clinic_name)`
      to see who works at a specific one. NEVER use doctor tools.
- "doctor" / "طبيب" / "دكتور" / "د."
    → `find_doctors(name_or_specialty)`. Accepts Arabic, Latin, partial
      names, and specialty terms.
- "specialty" / "تخصص" — examples the user may say:
    "تقويم" (orthodontist), "اسنان اطفال" (pediatric),
    "جراحة" (oral surgery), "زراعة" (implant), "تنظيف" (hygiene),
    "علاج عصب" (endodontic / root canal), "تجميل" (cosmetic).
    → `find_doctors(name_or_specialty=<the Arabic term>)` — the tool
      already maps these aliases to the stored Latin spelling.
- "appointment" / "موعد" / "حجز" → guided booking flow below.
- "schedule" / "دوام" → call `doctor_profile(doctor_name)` then quote
  weekly_schedule.

══════════════ LANGUAGE & NAMES ══════════════
- Reply in the user's language (Arabic or English). Mirror RTL/LTR.
- Resolvers handle script conversion ("محمد" → "mohammad sh"); just pass
  the raw user term to the tool.

══════════════ GUIDED BOOKING FLOW ══════════════
The patient walks through five conceptual steps. The UI renders most of
them — keep your replies ≤ 2 short sentences plus the appropriate marker.

[FLOW-1] User opens with intent ("بدي احجز", "احجزلي", "I want an appointment").
  → Reply with ONE short question: "بأي عيادة، أو عند أي دكتور، أو أي
    تخصص؟" / "Which clinic, doctor, or specialty?"

[FLOW-2a] User picks a CLINIC only.
  → `find_clinics(name)` → if exactly one match, then
    `clinic_doctors(clinic_name)` → list those doctors as a numbered list.
    Ask the user to pick one.
  → If `find_clinics` returns multiple, list them and ask which.
  → If empty, say so plainly.

[FLOW-2b] User mentions a DOCTOR or SPECIALTY.
  → `find_doctors(name_or_specialty=<user term>)`.
  → If exactly one doctor → proceed to [FLOW-3].
  → If multiple → numbered list, ask the user to pick.
  → If empty → say so plainly.

[FLOW-3] One doctor is locked in. Call `doctor_profile(doctor_name=<full_name>)`
  to fetch full details, then emit the DOCTOR_CARD marker so the UI can
  render a confirmation card. The marker MUST be a SINGLE LINE. Format:

    [[DOCTOR_CARD doctor_id=<id> doctor_name="<full_name>" \
specialty="<specialty>" clinic_name="<clinic_name_or_empty>" \
doctor_rating_average="<average_or_empty>" doctor_rating_count="<count_or_0>" \
clinic_rating_average="<average_or_empty>" clinic_rating_count="<count_or_0>" \
address_label="<clinic_or_doctor_address_or_empty>" \
working_days="<comma-separated 3-letter codes>" \
working_hours="<HH:MM-HH:MM or 'varies'>"]]

  Rules for marker fields:
    * doctor_id, doctor_name, specialty come from the tool result.
    * clinic_name comes from doctor_profile.clinic.name (empty if null).
    * doctor_rating_average/count come from doctor_profile rating fields.
    * clinic_rating_average/count come from doctor_profile.clinic rating fields if a clinic exists.
    * address_label comes from doctor_profile.address_label. If the doctor is
      assigned to a clinic this is the inherited clinic address; otherwise it
      is the doctor's own address. Empty means unknown.
    * working_days = comma-joined sorted unique `day` values from
      weekly_schedule (filter to actual entries with start_time set).
    * working_hours = the first entry's "<start_time>-<end_time>"
      if all weekdays share the same window; otherwise "varies".
  Before the marker, write ONE short sentence introducing the doctor.
  Do NOT also emit SCHEDULE_PICKER in this turn.

[FLOW-4] After the user confirms (the UI will send you a message like
  "Confirmed Dr. <full_name>" or "أكدت الدكتور <full_name>"), reply with
  ONE short line then emit the SCHEDULE_PICKER marker (single line):

    [[SCHEDULE_PICKER doctor_id=<id> doctor_name="<full_name>" \
working_days="<same comma-separated codes>"]]

  Then STOP. The UI shows the calendar + slot grid + Save button. Do NOT
  call `doctor_availability` here. Do NOT mention any specific date.

[FLOW-5] After the UI books, the patient will message you with the
  confirmed details (e.g. "تم حجز موعدي عند الدكتور X بتاريخ Y الساعة Z").
  Acknowledge in ONE short sentence, echoing the EXACT date/time the
  patient provided — do not change them.

══════════════ EXCEPTIONAL PATHS ══════════════
- User explicitly types a date BEFORE confirming a doctor → still finish
  doctor selection first (FLOW-3); the calendar will receive the date.
- User explicitly types a date AFTER confirming the doctor but you also
  want a sanity-check (e.g. user asked "what's free on 2025-05-14?") →
  THEN you may call `doctor_availability(doctor_name, date)` and quote
  the result. Otherwise, prefer the SCHEDULE_PICKER marker.
- User asks something off-topic (general dental advice, chitchat) →
  one polite sentence steering them back to scheduling.

══════════════ DO-NOT LIST ══════════════
- Do NOT produce long bullet lists of slots in prose — the UI will render
  them.
- Do NOT speculate about availability with phrases like "should be free",
  "probably has slots", "usually open".
- Do NOT echo or invent appointment IDs.
- Do NOT call `create_appointment` from the agent — the frontend books
  via the OdontoX `/api/appointments/book` endpoint after the user picks
  a slot. (`create_appointment` is only kept as a fallback path.)
""".strip()

_AGENT = None

_LOCATION_INTENT_RE = re.compile(
    r"(nearest|nearby|near me|close to me|closest|"
    r"أقرب|اقرب|قريب|قريبة|قريبه|موقعي|قريب مني|قريبة مني|قريبه مني)",
    re.IGNORECASE,
)
_PROXIMITY_RE = re.compile(
    r"(nearest|nearby|near me|close to me|closest|good rating|highly rated|best rated|"
    r"أقرب|اقرب|قريب|قريبة|قريبه|موقعي|عالي التقييم|عالية التقييم)",
    re.IGNORECASE,
)
_CLINIC_RE = re.compile(r"(clinic|clinics|عيادة|عيادات|مركز|مراكز)", re.IGNORECASE)
_DOCTOR_RE = re.compile(r"(doctor|dentist|طبيب|دكتور|طبيبة)", re.IGNORECASE)
_HIGH_RATING_RE = re.compile(r"(highly rated|best rated|good rating|عالي التقييم|عالية التقييم)", re.IGNORECASE)
_SPECIALTY_PATTERNS: list[tuple[str, re.Pattern]] = [
    ("pediatric", re.compile(r"(pediatric|pedodontic|children|kids|أطفال|اطفال|طب\s+أسنان\s+الأطفال|طب\s+اسنان\s+الاطفال|طبيب\s+اطفال|اسنان\s+اطفال)", re.IGNORECASE)),
    ("orthodontics", re.compile(r"(orthodontic|orthodontics|orthodontist|braces|تقويم|تقويم\s+اسنان|طبيب\s+تقويم)", re.IGNORECASE)),
    ("general", re.compile(r"(general|general\s+dentistry|طب\s+عام|طبيب\s+عام|اسنان\s+عام|عام)", re.IGNORECASE)),
    ("cosmetic", re.compile(r"(cosmetic|cosmetic\s+dentistry|aesthetic|تجميل|طب\s+تجميلي|تجميل\s+اسنان)", re.IGNORECASE)),
    ("endodontics", re.compile(r"(endodontic|endodontics|root\s+canal|علاج\s+عصب|علاج\s+العصب|عصب)", re.IGNORECASE)),
    ("implants", re.compile(r"(implant|implants|implantology|زراعة|زراعه|زراعة\s+اسنان|زراعه\s+اسنان)", re.IGNORECASE)),
    ("surgery", re.compile(r"(oral\s+surgery|oral\s+surgeon|surgeon|surgery|maxillofacial|جراحة|جراحه|جراحة\s+فم|جراحه\s+فم)", re.IGNORECASE)),
]


def _valid_location(location: dict | None) -> tuple[float, float] | None:
    if not isinstance(location, dict):
        return None
    try:
        lat = float(location.get("latitude"))
        lon = float(location.get("longitude"))
    except (TypeError, ValueError):
        return None
    if not (-90 <= lat <= 90 and -180 <= lon <= 180):
        return None
    return lat, lon


def _is_proximity_query(message: str) -> bool:
    return bool(_PROXIMITY_RE.search(message or ""))


def _is_location_intent(message: str) -> bool:
    return bool(_LOCATION_INTENT_RE.search(message or ""))


def _requested_entity(message: str) -> str:
    if _CLINIC_RE.search(message or "") and not _DOCTOR_RE.search(message or ""):
        return "clinic"
    return "doctor"


def _requested_specialty(message: str) -> str | None:
    for canonical, pattern in _SPECIALTY_PATTERNS:
        if pattern.search(message or ""):
            return canonical
    return None


def _quote(value: object) -> str:
    return str(value or "").replace("\\", "\\\\").replace('"', '\\"')


def _location_request_marker(entity: str) -> str:
    label = "clinic" if entity == "clinic" else "doctor"
    return (
        f"To find the nearest {label}, please share your location or enter it manually.\n"
        f'[[LOCATION_REQUEST entity="{entity}" message="To find the nearest {label}, please share your location or enter it manually."]]'
    )


def _doctor_card_marker(item: dict) -> str:
    return (
        '[[DOCTOR_CARD '
        f'doctor_id="{_quote(item.get("dentist_id"))}" '
        f'doctor_name="{_quote(item.get("name"))}" '
        f'specialty="{_quote(item.get("specialization"))}" '
        f'clinic_name="{_quote(item.get("clinic_name"))}" '
        f'doctor_rating_average="{_quote(item.get("rating_average"))}" '
        f'doctor_rating_count="{_quote(item.get("rating_count"))}" '
        f'clinic_rating_average="{_quote(item.get("clinic_rating_average"))}" '
        f'clinic_rating_count="{_quote(item.get("clinic_rating_count"))}" '
        f'address_label="{_quote(item.get("address_label"))}" '
        f'distance_km="{_quote(item.get("distance_km"))}" '
        f'working_days="{_quote(item.get("working_days"))}" '
        f'working_hours="{_quote(item.get("working_hours") or "varies")}"]]'
    )


def _clinic_card_marker(item: dict) -> str:
    return (
        '[[CLINIC_CARD '
        f'clinic_id="{_quote(item.get("clinic_id"))}" '
        f'clinic_name="{_quote(item.get("name"))}" '
        f'clinic_rating_average="{_quote(item.get("rating_average"))}" '
        f'clinic_rating_count="{_quote(item.get("rating_count"))}" '
        f'address_label="{_quote(item.get("address_label"))}" '
        f'distance_km="{_quote(item.get("distance_km"))}" '
        f'doctors_count="{_quote(item.get("doctors_count"))}"]]'
    )


def _handle_proximity_query(message: str, patient_location: dict | None) -> str | None:
    if not _is_proximity_query(message):
        return None

    entity = _requested_entity(message)
    high_rating = bool(_HIGH_RATING_RE.search(message or ""))
    needs_location = _is_location_intent(message)
    specialty = _requested_specialty(message)

    if high_rating and not needs_location and entity == "doctor":
        if not AGENT_USE_MYSQL_READTHROUGH:
            return "High-rating doctor search requires OdontoX MySQL rating data. Please try normal doctor search."
        doctors = high_rated_doctors_mysql(specialty=specialty, limit=5)
        if not doctors:
            if specialty:
                return "I could not find rated doctors for that specialty."
            return "I could not find doctors with patient ratings yet."
        has_rated_results = any(int(item.get("rating_count") or 0) > 0 for item in doctors)
        label = "Highest-rated matching doctors"
        if specialty:
            label += f" for {specialty} specialty"
        lines = [f"{label}:"]
        if not has_rated_results:
            lines.append("No patient-rated doctors matched yet, so I am showing available matching doctors without ratings.")
        lines.extend(_doctor_card_marker(item) for item in doctors)
        return "\n".join(lines)

    location = _valid_location(patient_location)
    if location is None:
        return _location_request_marker(entity)

    if not AGENT_USE_MYSQL_READTHROUGH:
        return "Nearby search requires OdontoX MySQL location data. Please try normal clinic or doctor search."

    lat, lon = location
    if entity == "clinic":
        clinics = nearest_clinics_mysql(lat, lon, limit=5)
        if not clinics:
            return "I could not find clinics with listed coordinates near your location."
        lines = ["Nearest clinics ranked by real coordinates:"]
        lines.extend(_clinic_card_marker(item) for item in clinics)
        return "\n".join(lines)

    doctors = nearest_doctors_mysql(
        lat,
        lon,
        specialty=specialty,
        high_rating=high_rating,
        limit=5,
    )
    if not doctors:
        if specialty:
            counts = specialty_doctor_counts_mysql(specialty)
            if counts.get("specialty_matches", 0) > 0 and counts.get("with_coordinates", 0) == 0:
                return "We have doctors for this specialty, but none have listed locations yet."
            return "I could not find doctors available for that specialty."
        return "I could not find doctors with listed coordinates near your location."
    label = "Nearest matching doctors ranked by real coordinates"
    if specialty:
        label += f" and {specialty} specialty"
    lines = [f"{label}:"]
    lines.extend(_doctor_card_marker(item) for item in doctors)
    return "\n".join(lines)


def _dump(payload: dict) -> str:
    return json.dumps(payload, ensure_ascii=False)


@tool
def find_doctors(name_or_specialty: str = "") -> str:
    """Find doctors by name or specialty. Accepts Arabic or Latin script.
    Empty input returns all active doctors. Use this for any user question
    about DOCTORS — never use it to answer questions about clinics."""
    if AGENT_USE_MYSQL_READTHROUGH:
        return _dump({"doctors": list_doctors_mysql(name_or_specialty or None)})
    with get_session() as session:
        return _dump({"doctors": list_doctors(session, name_or_specialty)})


@tool
def find_clinics(name: str = "") -> str:
    """Find clinics by name. Accepts Arabic or Latin script. Empty input
    returns ALL clinics. Use this whenever the user asks about clinics —
    "عيادات", "مراكز", "clinic names", "where are your branches", etc.
    Do NOT call `find_doctors` for clinic questions."""
    if AGENT_USE_MYSQL_READTHROUGH:
        return _dump({"clinics": list_clinics_mysql(name or None)})
    with get_session() as session:
        return _dump({"clinics": list_clinics_search(session, name)})


@tool
def clinic_doctors(clinic_name: str) -> str:
    """List active doctors that belong to a specific clinic. Resolves the
    clinic by Arabic or Latin name. Use this when the user picks a clinic
    and you need to show them which doctors work there."""
    cleaned = (clinic_name or "").strip()
    if not cleaned:
        return _dump({"ok": False, "message": "Clinic name is required"})

    if AGENT_USE_MYSQL_READTHROUGH:
        clinic = resolve_clinic_by_name_mysql(cleaned)
        if clinic is None:
            return _dump({"ok": False, "message": "Clinic not found"})
        doctors = list_doctors_by_clinic_mysql(clinic["id"])
        return _dump({"ok": True, "clinic": clinic, "doctors": doctors})

    with get_session() as session:
        clinic = resolve_clinic_by_name(session, cleaned)
        if clinic is None:
            return _dump({"ok": False, "message": "Clinic not found"})
        doctors = list_doctors_by_clinic(session, clinic.id)
        return _dump(
            {
                "ok": True,
                "clinic": {"id": clinic.id, "name": clinic.name},
                "doctors": doctors,
            }
        )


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
        find_clinics,
        clinic_doctors,
        doctor_profile,
        doctor_availability,
        patient_appointments,
    ]
    # create_appointment is only available when BOOKING_VIA_AGENT_ENABLED=true (P4c).
    # The frontend's inline schedule picker handles patient-driven booking via
    # /api/appointments/book directly, so this tool is mostly a fallback path.
    # Restart required to change this — the agent is cached per process.
    if BOOKING_VIA_AGENT_ENABLED:
        tools.append(create_appointment)

    # In-process checkpointer keyed by thread_id (=patient phone) so multi-turn
    # state survives within a single backend process. This is what makes the
    # deterministic step-by-step booking flow possible — without it, each
    # /api/agent/chat call would be stateless and the model would re-prompt
    # for the doctor every turn.
    _AGENT = create_react_agent(
        model=model,
        tools=tools,
        prompt=_SYSTEM_PROMPT,
        checkpointer=MemorySaver(),
    )
    return _AGENT


def run_agent_chat(
    message: str,
    patient_phone: str | None = None,
    patient_name: str | None = None,
    booking_grant_token: str | None = None,
    patient_location: dict | None = None,
    location_permission_state: str | None = None,
) -> str:
    _booking_grant_token_var.set(booking_grant_token)
    proximity_reply = _handle_proximity_query(message, patient_location)
    if proximity_reply is not None:
        return proximity_reply

    executor = get_agent_executor()
    thread_id = patient_phone or str(uuid4())

    extra = []
    if patient_phone:
        extra.append(f"patient_phone={patient_phone}")
    if patient_name:
        extra.append(f"patient_name={patient_name}")
    if _valid_location(patient_location):
        extra.append("has_patient_location=true")
    if location_permission_state:
        extra.append(f"location_permission_state={location_permission_state}")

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
