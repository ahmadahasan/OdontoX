from __future__ import annotations

from datetime import date
from pathlib import Path

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from .agent import run_agent_chat
from .config import AGENT_USE_MYSQL_READTHROUGH, get_runtime_diagnostics
from .db import get_session
from .schemas import AgentChatRequest, BookingCreate, ScheduleUpsertRequest
from .service import (
    create_booking,
    get_doctor_availability,
    get_doctor_profile,
    get_patient_bookings,
    init_schema,
    list_clinics,
    list_doctors,
    list_doctors_by_clinic,
    upsert_schedule_rule,
)

if AGENT_USE_MYSQL_READTHROUGH:
    from .mysql_read import (
        get_doctor_availability_mysql,
        get_doctor_profile_mysql,
        get_patient_bookings_mysql,
        list_clinics_mysql,
        list_doctors_by_clinic_mysql,
        list_doctors_mysql,
    )

app = FastAPI(title="Dental Doctor Agent API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"
app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


@app.on_event("startup")
def on_startup():
    init_schema()


@app.get("/")
def serve_ui():
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/health")
def health():
    return {"ok": True, "service": "doctor-agent", "config": get_runtime_diagnostics()}


@app.get("/api/doctors")
def api_list_doctors(search: str | None = Query(default=None)):
    if AGENT_USE_MYSQL_READTHROUGH:
        return {"ok": True, "items": list_doctors_mysql(search)}
    with get_session() as session:
        return {"ok": True, "items": list_doctors(session, search)}


@app.get("/api/clinics")
def api_list_clinics():
    if AGENT_USE_MYSQL_READTHROUGH:
        return {"ok": True, "items": list_clinics_mysql()}
    with get_session() as session:
        return {"ok": True, "items": list_clinics(session)}


@app.get("/api/clinics/{clinic_id}/doctors")
def api_list_clinic_doctors(clinic_id: int):
    if AGENT_USE_MYSQL_READTHROUGH:
        return {"ok": True, "items": list_doctors_by_clinic_mysql(clinic_id)}
    with get_session() as session:
        return {"ok": True, "items": list_doctors_by_clinic(session, clinic_id)}


@app.get("/api/doctors/{doctor_id}")
def api_doctor_profile(doctor_id: int):
    if AGENT_USE_MYSQL_READTHROUGH:
        profile = get_doctor_profile_mysql(doctor_id)
        if profile is None:
            raise HTTPException(status_code=404, detail="Doctor not found")
        return {"ok": True, "doctor": profile}
    with get_session() as session:
        profile = get_doctor_profile(session, doctor_id)
        if profile is None:
            raise HTTPException(status_code=404, detail="Doctor not found")
        return {"ok": True, "doctor": profile}


@app.get("/api/doctors/{doctor_id}/availability")
def api_doctor_availability(doctor_id: int, target_date: str = Query(..., description="YYYY-MM-DD")):
    try:
        parsed_date = date.fromisoformat(target_date)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid date format. Use YYYY-MM-DD") from exc

    if AGENT_USE_MYSQL_READTHROUGH:
        payload = get_doctor_availability_mysql(doctor_id, parsed_date)
        if not payload.get("ok"):
            raise HTTPException(status_code=404, detail=payload.get("message", "Not found"))
        return payload

    with get_session() as session:
        payload = get_doctor_availability(session, doctor_id, parsed_date)
        if not payload.get("ok"):
            raise HTTPException(status_code=404, detail=payload.get("message", "Not found"))
        return payload


@app.post("/api/bookings")
def api_create_booking(request: BookingCreate):
    with get_session() as session:
        result = create_booking(
            session=session,
            doctor_id=request.doctor_id,
            patient_name=request.patient_name,
            patient_phone=request.patient_phone,
            appointment_date=request.appointment_date,
            start_time_hhmm=request.start_time,
        )
        if not result.get("ok"):
            raise HTTPException(status_code=400, detail=result.get("message", "Could not create booking"))
        return result


@app.get("/api/patients/by-phone/{patient_phone}/bookings")
def api_patient_bookings(patient_phone: str):
    if AGENT_USE_MYSQL_READTHROUGH:
        return get_patient_bookings_mysql(patient_phone)
    with get_session() as session:
        return get_patient_bookings(session, patient_phone)


@app.post("/api/doctors/{doctor_id}/schedule")
def api_upsert_schedule(doctor_id: int, request: ScheduleUpsertRequest):
    with get_session() as session:
        result = upsert_schedule_rule(
            session=session,
            doctor_id=doctor_id,
            clinic_id=request.clinic_id,
            weekday=request.weekday,
            start_time_hhmm=request.start_time,
            end_time_hhmm=request.end_time,
            slot_minutes=request.slot_minutes,
            is_working_day=request.is_working_day,
        )
        if not result.get("ok"):
            raise HTTPException(status_code=400, detail=result.get("message", "Could not update schedule"))
        return result


@app.post("/api/agent/chat")
def api_agent_chat(request: AgentChatRequest):
    try:
        reply = run_agent_chat(
            message=request.message,
            patient_phone=request.patient_phone,
            patient_name=request.patient_name,
            booking_grant_token=request.booking_grant_token,
            patient_location=request.patient_location,
            location_permission_state=request.location_permission_state,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    return {"ok": True, "reply": reply}
