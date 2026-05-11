"""MySQL read-through service for OdontoX source-of-truth data.

Reads doctors, clinics, availability (time_slots), and appointments directly
from the OdontoX MySQL database instead of the PG agent-local copy.

Feature-flagged via AGENT_USE_MYSQL_READTHROUGH env var.
"""

from __future__ import annotations

import os
import time as _time
from contextlib import contextmanager
from datetime import date, time
from functools import wraps
from typing import Any

from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session, sessionmaker

_MYSQL_URL = os.getenv("MYSQL_URL", "").strip()

_engine = None
_SessionLocal = None

_cache: dict[str, tuple[float, Any]] = {}
_CACHE_TTL_S = 60


def _get_engine():
    global _engine, _SessionLocal
    if _engine is None:
        if not _MYSQL_URL:
            raise RuntimeError("MYSQL_URL is not configured for MySQL read-through")
        _engine = create_engine(_MYSQL_URL, future=True, pool_pre_ping=True, pool_size=5)
        _SessionLocal = sessionmaker(bind=_engine, autoflush=False, autocommit=False, future=True)
    return _engine


@contextmanager
def get_mysql_session():
    _get_engine()
    session = _SessionLocal()
    try:
        yield session
    finally:
        session.close()


def _cached(ttl: float = _CACHE_TTL_S):
    """Simple TTL cache decorator keyed on function name + all args."""
    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, bypass_cache: bool = False, **kwargs):
            cache_key = f"{fn.__name__}:{args}:{sorted(kwargs.items())}"
            if not bypass_cache:
                entry = _cache.get(cache_key)
                if entry and (_time.time() - entry[0]) < ttl:
                    return entry[1]
            result = fn(*args, **kwargs)
            _cache[cache_key] = (_time.time(), result)
            return result
        return wrapper
    return decorator


# ---------------------------------------------------------------------------
# Read functions — map PG service.py interface to OdontoX MySQL schema
# ---------------------------------------------------------------------------

ROLE_DENTIST = 2  # roles table: 1=admin, 2=dentist, 3=patient


@_cached()
def list_doctors_mysql(search: str | None = None) -> list[dict]:
    """List active dentists, optionally filtered by name or specialization."""
    with get_mysql_session() as session:
        base = text("""
            SELECT u.id, u.full_name, d.specialization
            FROM users u
            JOIN dentists d ON d.user_id = u.id
            WHERE u.role_id = :role AND u.is_active = 1
              AND (:search IS NULL OR u.full_name LIKE :pattern OR d.specialization LIKE :pattern)
            ORDER BY u.full_name
        """)
        pattern = f"%{search.strip()}%" if search else None
        rows = session.execute(base, {"role": ROLE_DENTIST, "search": search, "pattern": pattern}).fetchall()
        return [
            {"id": r[0], "full_name": r[1], "specialty": r[2] or "General Dentistry"}
            for r in rows
        ]


@_cached()
def resolve_doctor_by_name_mysql(doctor_name: str) -> dict | None:
    """Find a single active dentist by exact or partial name match. Returns {id, full_name, specialty} or None."""
    cleaned = doctor_name.strip()
    if not cleaned:
        return None

    with get_mysql_session() as session:
        exact = session.execute(text("""
            SELECT u.id, u.full_name, d.specialization
            FROM users u JOIN dentists d ON d.user_id = u.id
            WHERE u.role_id = :role AND u.is_active = 1
              AND LOWER(u.full_name) = LOWER(:name)
            LIMIT 1
        """), {"role": ROLE_DENTIST, "name": cleaned}).fetchone()

        if exact:
            return {"id": exact[0], "full_name": exact[1], "specialty": exact[2] or "General Dentistry"}

        partial = session.execute(text("""
            SELECT u.id, u.full_name, d.specialization
            FROM users u JOIN dentists d ON d.user_id = u.id
            WHERE u.role_id = :role AND u.is_active = 1
              AND u.full_name LIKE :pattern
            LIMIT 1
        """), {"role": ROLE_DENTIST, "pattern": f"%{cleaned}%"}).fetchone()

        if partial:
            return {"id": partial[0], "full_name": partial[1], "specialty": partial[2] or "General Dentistry"}

    return None


@_cached()
def get_doctor_profile_mysql(doctor_id: int) -> dict | None:
    """Get doctor bio, specialty, and clinic info."""
    with get_mysql_session() as session:
        row = session.execute(text("""
            SELECT u.id, u.full_name, d.specialization, d.bio, c.id AS clinic_id, c.name AS clinic_name
            FROM users u
            JOIN dentists d ON d.user_id = u.id
            LEFT JOIN clinics c ON c.id = d.clinic_id
            WHERE u.id = :did AND u.role_id = :role AND u.is_active = 1
        """), {"did": doctor_id, "role": ROLE_DENTIST}).fetchone()

        if not row:
            return None

        return {
            "id": row[0],
            "full_name": row[1],
            "specialty": row[2] or "General Dentistry",
            "biography": row[3] or "",
            "clinic": {"id": row[4], "name": row[5]} if row[4] else None,
        }


def get_doctor_availability_mysql(doctor_id: int, target_date: date) -> dict:
    """Get available/booked time slots for a doctor on a specific date. Always bypasses cache."""
    from .scheduler import format_time_hhmm, weekday_label_ar, date_to_weekday_index

    with get_mysql_session() as session:
        # Verify doctor exists
        doc = session.execute(text("""
            SELECT u.id, u.full_name FROM users u
            WHERE u.id = :did AND u.role_id = :role AND u.is_active = 1
        """), {"did": doctor_id, "role": ROLE_DENTIST}).fetchone()

        if not doc:
            return {"ok": False, "message": "الطبيب غير موجود", "slots": []}

        # Get all time_slots for this doctor on this date
        slots = session.execute(text("""
            SELECT ts.id, ts.start_time, ts.end_time, ts.status, ts.patient_id,
                   ts.clinic_id, c.name AS clinic_name, ts.type
            FROM time_slots ts
            LEFT JOIN clinics c ON c.id = ts.clinic_id
            WHERE ts.dentist_id = :did AND ts.slot_date = :sdate
              AND ts.type = 'appointment'
            ORDER BY ts.start_time
        """), {"did": doctor_id, "sdate": str(target_date)}).fetchall()

        if not slots:
            return {
                "ok": True,
                "doctor_id": doc[0],
                "doctor_name": doc[1],
                "date": str(target_date),
                "weekday_ar": weekday_label_ar(date_to_weekday_index(target_date)),
                "clinic": None,
                "slots": [],
                "message": "لا يوجد مواعيد متاحة للطبيب في هذا اليوم",
            }

        clinic_info = None
        slots_payload = []
        for s in slots:
            slot_id, start_t, end_t, status, patient_id, clinic_id, clinic_name, slot_type = s
            if clinic_info is None and clinic_id:
                clinic_info = {"id": clinic_id, "name": clinic_name}

            start_str = start_t.strftime("%H:%M") if hasattr(start_t, "strftime") else str(start_t)[:5]
            slots_payload.append({
                "slot_id": slot_id,
                "time": start_str,
                "status": status,
                "patient_id": patient_id,
            })

        return {
            "ok": True,
            "doctor_id": doc[0],
            "doctor_name": doc[1],
            "date": str(target_date),
            "weekday_ar": weekday_label_ar(date_to_weekday_index(target_date)),
            "clinic": clinic_info,
            "slots": slots_payload,
            "message": "تم تحميل المواعيد بنجاح",
        }


@_cached()
def get_patient_bookings_mysql(patient_phone: str) -> dict:
    """Get all booked/confirmed appointments for a patient by phone."""
    with get_mysql_session() as session:
        rows = session.execute(text("""
            SELECT a.id, a.status, ts.slot_date, ts.start_time, ts.end_time,
                   doc.full_name AS doctor_name, d.specialization,
                   c.name AS clinic_name, pat.full_name AS patient_name, pat.phone
            FROM appointments a
            JOIN time_slots ts ON ts.id = a.slot_id
            JOIN users doc ON doc.id = a.dentist_id
            JOIN dentists d ON d.user_id = doc.id
            LEFT JOIN clinics c ON c.id = ts.clinic_id
            JOIN users pat ON pat.id = a.patient_id
            WHERE pat.phone = :phone AND a.status IN ('confirmed', 'completed')
            ORDER BY ts.slot_date, ts.start_time
        """), {"phone": patient_phone.strip()}).fetchall()

        items = []
        for r in rows:
            start_str = r[3].strftime("%H:%M") if hasattr(r[3], "strftime") else str(r[3])[:5]
            items.append({
                "booking_id": r[0],
                "status": r[1],
                "date": str(r[2]),
                "time": start_str,
                "doctor_name": r[5],
                "specialty": r[6] or "General Dentistry",
                "clinic_name": r[7],
                "patient_name": r[8],
                "patient_phone": r[9],
            })

        return {
            "ok": True,
            "total": len(items),
            "bookings": items,
            "message": "تم جلب المواعيد بنجاح" if items else "لا يوجد مواعيد محجوزة لهذا المستخدم",
        }
