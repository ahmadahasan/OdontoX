from __future__ import annotations

from datetime import date, datetime, timedelta

from sqlalchemy import or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from .config import DEFAULT_SLOT_MINUTES
from .db import Base, engine
from .models import Appointment, Clinic, Doctor, DoctorAvailabilityRule, Patient
from .scheduler import (
    date_to_weekday_index,
    format_time_hhmm,
    generate_slots,
    parse_time_hhmm,
    weekday_label_ar,
)


def init_schema() -> None:
    Base.metadata.create_all(bind=engine)


def list_clinics(session: Session) -> list[dict]:
    clinics = session.execute(select(Clinic).order_by(Clinic.name.asc())).scalars().all()
    return [
        {
            "id": clinic.id,
            "name": clinic.name,
            "address": clinic.address,
            "location_url": clinic.location_url,
        }
        for clinic in clinics
    ]


def list_doctors(session: Session, search: str | None = None) -> list[dict]:
    """List active doctors with Arabic-aware name + specialty matching.

    Mirrors `list_doctors_mysql` so behaviour is consistent across PG and
    MySQL read-through. The candidate expansion covers both transliterated
    names (محمد → mohammad) and specialty aliases (تقويم → orthodontist).
    """
    if not search or not search.strip():
        doctors = (
            session.execute(
                select(Doctor)
                .where(Doctor.is_active.is_(True))
                .order_by(Doctor.full_name.asc())
            )
            .scalars()
            .all()
        )
        return [
            {"id": d.id, "full_name": d.full_name, "specialty": d.specialty}
            for d in doctors
        ]

    from .mysql_read import _candidate_search_terms, _specialty_candidates

    name_cands = _candidate_search_terms(search)
    spec_cands = _specialty_candidates(search)
    all_cands = list(dict.fromkeys([*name_cands, *spec_cands]))

    seen: set[int] = set()
    results: list[dict] = []
    for cand in all_cands:
        token = f"%{cand}%"
        rows = (
            session.execute(
                select(Doctor)
                .where(Doctor.is_active.is_(True))
                .where(or_(Doctor.full_name.ilike(token), Doctor.specialty.ilike(token)))
                .order_by(Doctor.full_name.asc())
            )
            .scalars()
            .all()
        )
        for d in rows:
            if d.id not in seen:
                seen.add(d.id)
                results.append(
                    {"id": d.id, "full_name": d.full_name, "specialty": d.specialty}
                )
    return results


def list_doctors_by_clinic(session: Session, clinic_id: int) -> list[dict]:
    doctors = (
        session.execute(
            select(Doctor)
            .join(DoctorAvailabilityRule, DoctorAvailabilityRule.doctor_id == Doctor.id)
            .where(Doctor.is_active.is_(True), DoctorAvailabilityRule.clinic_id == clinic_id)
            .distinct()
            .order_by(Doctor.full_name.asc())
        )
        .scalars()
        .all()
    )

    return [
        {
            "id": doctor.id,
            "full_name": doctor.full_name,
            "specialty": doctor.specialty,
        }
        for doctor in doctors
    ]


def get_doctor_profile(session: Session, doctor_id: int) -> dict | None:
    doctor = session.get(Doctor, doctor_id)
    if doctor is None:
        return None

    rules = (
        session.execute(
            select(DoctorAvailabilityRule)
            .where(DoctorAvailabilityRule.doctor_id == doctor_id)
            .options(joinedload(DoctorAvailabilityRule.clinic))
            .order_by(DoctorAvailabilityRule.weekday.asc())
        )
        .scalars()
        .all()
    )

    weekly_schedule: list[dict] = []
    for rule in rules:
        weekly_schedule.append(
            {
                "weekday": rule.weekday,
                "weekday_ar": weekday_label_ar(rule.weekday),
                "is_working_day": rule.is_working_day,
                "start_time": format_time_hhmm(rule.start_time),
                "end_time": format_time_hhmm(rule.end_time),
                "slot_minutes": rule.slot_minutes,
                "clinic": {
                    "id": rule.clinic.id,
                    "name": rule.clinic.name,
                    "address": rule.clinic.address,
                    "address_label": rule.clinic.address,
                    "location_url": rule.clinic.location_url,
                    "rating_average": None,
                    "rating_count": 0,
                },
            }
        )

    first_clinic = weekly_schedule[0]["clinic"] if weekly_schedule else None

    return {
        "id": doctor.id,
        "full_name": doctor.full_name,
        "specialty": doctor.specialty,
        "biography": doctor.biography,
        "address_label": first_clinic["address_label"] if first_clinic else None,
        "rating_average": None,
        "rating_count": 0,
        "clinic": first_clinic,
        "weekly_schedule": weekly_schedule,
    }


def resolve_doctor_by_name(session: Session, doctor_name: str) -> Doctor | None:
    """Find a doctor by name, with Arabic-script and partial-match tolerance.

    Mirrors `resolve_doctor_by_name_mysql` so behaviour is consistent whether
    the agent reads from the PG agent-local DB or the OdontoX MySQL source.
    """
    # Lazy import keeps the optional Arabic helpers out of the hot path when
    # the user query is plain Latin and matches on the first try.
    from .mysql_read import _candidate_search_terms

    cleaned = (doctor_name or "").strip()
    if not cleaned:
        return None

    candidates = _candidate_search_terms(cleaned)

    # 1) exact case-insensitive on each candidate
    for cand in candidates:
        row = session.execute(
            select(Doctor).where(
                Doctor.full_name.ilike(cand), Doctor.is_active.is_(True)
            )
        ).scalar_one_or_none()
        if row:
            return row

    # 2) substring LIKE on each candidate
    for cand in candidates:
        row = session.execute(
            select(Doctor)
            .where(Doctor.full_name.ilike(f"%{cand}%"), Doctor.is_active.is_(True))
            .order_by(Doctor.full_name.asc())
        ).scalar_one_or_none()
        if row:
            return row

    # 3) token-AND match — every whitespace-separated piece must appear
    for cand in candidates:
        tokens = [tok for tok in cand.split() if tok]
        if not tokens:
            continue
        stmt = select(Doctor).where(Doctor.is_active.is_(True))
        for tok in tokens:
            stmt = stmt.where(Doctor.full_name.ilike(f"%{tok}%"))
        row = session.execute(stmt.order_by(Doctor.full_name.asc())).scalar_one_or_none()
        if row:
            return row

    return None


def resolve_clinic_by_name(session: Session, clinic_name: str) -> Clinic | None:
    """Arabic-aware clinic lookup, parity with `resolve_clinic_by_name_mysql`."""
    from .mysql_read import _clinic_candidate_search_terms

    cleaned = (clinic_name or "").strip()
    if not cleaned:
        return None

    candidates = _candidate_search_terms(cleaned)

    for cand in candidates:
        row = session.execute(
            select(Clinic).where(Clinic.name.ilike(cand))
        ).scalar_one_or_none()
        if row:
            return row

    for cand in candidates:
        row = session.execute(
            select(Clinic).where(Clinic.name.ilike(f"%{cand}%")).order_by(Clinic.name.asc())
        ).scalar_one_or_none()
        if row:
            return row

    for cand in candidates:
        tokens = [tok for tok in cand.split() if tok]
        if not tokens:
            continue
        stmt = select(Clinic)
        for tok in tokens:
            stmt = stmt.where(Clinic.name.ilike(f"%{tok}%"))
        row = session.execute(stmt.order_by(Clinic.name.asc())).scalar_one_or_none()
        if row:
            return row

    return None


def list_clinics_search(session: Session, search: str | None) -> list[dict]:
    """List clinics, optionally filtered by an Arabic-aware name search."""
    if not search or not search.strip():
        return list_clinics(session)

    from .mysql_read import _candidate_search_terms

    seen: set[int] = set()
    results: list[dict] = []
    for cand in _clinic_candidate_search_terms(search):
        rows = (
            session.execute(
                select(Clinic).where(Clinic.name.ilike(f"%{cand}%")).order_by(Clinic.name.asc())
            )
            .scalars()
            .all()
        )
        for clinic in rows:
            if clinic.id not in seen:
                seen.add(clinic.id)
                results.append(
                    {
                        "id": clinic.id,
                        "name": clinic.name,
                        "address": clinic.address,
                        "location_url": clinic.location_url,
                    }
                )
    return results


def _get_rule_for_date(session: Session, doctor_id: int, target_date: date) -> DoctorAvailabilityRule | None:
    weekday = date_to_weekday_index(target_date)
    return session.execute(
        select(DoctorAvailabilityRule)
        .where(
            DoctorAvailabilityRule.doctor_id == doctor_id,
            DoctorAvailabilityRule.weekday == weekday,
        )
        .options(joinedload(DoctorAvailabilityRule.clinic))
    ).scalar_one_or_none()


def get_doctor_availability(session: Session, doctor_id: int, target_date: date) -> dict:
    doctor = session.get(Doctor, doctor_id)
    if doctor is None or not doctor.is_active:
        return {"ok": False, "message": "الطبيب غير موجود", "slots": []}

    rule = _get_rule_for_date(session, doctor_id, target_date)
    if rule is None or not rule.is_working_day:
        return {
            "ok": True,
            "doctor_id": doctor.id,
            "doctor_name": doctor.full_name,
            "date": str(target_date),
            "weekday_ar": weekday_label_ar(date_to_weekday_index(target_date)),
            "clinic": None,
            "slots": [],
            "message": "لا يوجد دوام للطبيب في هذا اليوم",
        }

    if rule.end_time <= rule.start_time:
        return {
            "ok": False,
            "message": "إعدادات دوام الطبيب غير صالحة: وقت النهاية يجب أن يكون بعد البداية",
            "slots": [],
        }

    generated_slots = generate_slots(rule.start_time, rule.end_time, rule.slot_minutes or DEFAULT_SLOT_MINUTES)

    appointments = (
        session.execute(
            select(Appointment)
            .where(
                Appointment.doctor_id == doctor_id,
                Appointment.appointment_date == target_date,
                Appointment.status == "booked",
            )
            .options(joinedload(Appointment.patient))
        )
        .scalars()
        .all()
    )

    booked_map: dict[str, Appointment] = {format_time_hhmm(a.start_time): a for a in appointments}
    slots_payload: list[dict] = []

    for slot in generated_slots:
        slot_key = format_time_hhmm(slot)
        booked_appointment = booked_map.get(slot_key)
        status = "booked" if booked_appointment else "available"
        slots_payload.append(
            {
                "time": slot_key,
                "status": status,
                "patient_name": booked_appointment.patient.full_name if booked_appointment else None,
            }
        )

    return {
        "ok": True,
        "doctor_id": doctor.id,
        "doctor_name": doctor.full_name,
        "date": str(target_date),
        "weekday_ar": weekday_label_ar(date_to_weekday_index(target_date)),
        "clinic": {
            "id": rule.clinic.id,
            "name": rule.clinic.name,
            "address": rule.clinic.address,
            "location_url": rule.clinic.location_url,
        },
        "slots": slots_payload,
        "message": "تم تحميل المواعيد بنجاح",
    }


def _get_or_create_patient(session: Session, full_name: str, phone: str) -> Patient:
    existing = session.execute(select(Patient).where(Patient.phone == phone)).scalar_one_or_none()
    if existing:
        if existing.full_name != full_name:
            existing.full_name = full_name
        return existing

    patient = Patient(full_name=full_name, phone=phone)
    session.add(patient)
    session.flush()
    return patient


def create_booking(
    session: Session,
    doctor_id: int,
    patient_name: str,
    patient_phone: str,
    appointment_date: date,
    start_time_hhmm: str,
) -> dict:
    doctor = session.get(Doctor, doctor_id)
    if doctor is None or not doctor.is_active:
        return {"ok": False, "message": "الطبيب غير موجود"}

    rule = _get_rule_for_date(session, doctor_id, appointment_date)
    if rule is None or not rule.is_working_day:
        return {"ok": False, "message": "لا يوجد دوام للطبيب في هذا اليوم"}

    try:
        start_time = parse_time_hhmm(start_time_hhmm)
    except ValueError:
        return {"ok": False, "message": "صيغة الوقت غير صحيحة، استخدم HH:MM"}

    valid_slots = {
        format_time_hhmm(slot)
        for slot in generate_slots(rule.start_time, rule.end_time, rule.slot_minutes or DEFAULT_SLOT_MINUTES)
    }
    if start_time_hhmm not in valid_slots:
        return {"ok": False, "message": "الموعد المختار ليس ضمن أوقات الدوام المتاحة"}

    already_booked = session.execute(
        select(Appointment).where(
            Appointment.doctor_id == doctor_id,
            Appointment.appointment_date == appointment_date,
            Appointment.start_time == start_time,
            Appointment.status == "booked",
        )
    ).scalar_one_or_none()
    if already_booked:
        return {"ok": False, "message": "هذا الموعد محجوز بالفعل"}

    patient = _get_or_create_patient(session, patient_name.strip(), patient_phone.strip())
    end_time = (
        datetime.combine(appointment_date, start_time) + timedelta(minutes=rule.slot_minutes or DEFAULT_SLOT_MINUTES)
    ).time()

    appointment = Appointment(
        doctor_id=doctor.id,
        clinic_id=rule.clinic_id,
        patient_id=patient.id,
        appointment_date=appointment_date,
        start_time=start_time,
        end_time=end_time,
        status="booked",
    )
    session.add(appointment)
    try:
        session.flush()
    except IntegrityError:
        session.rollback()
        return {"ok": False, "message": "هذا الموعد محجوز بالفعل"}

    return {
        "ok": True,
        "message": "تم تخزين الموعد بنجاح ✅",
        "appointment": {
            "id": appointment.id,
            "doctor_name": doctor.full_name,
            "specialty": doctor.specialty,
            "clinic_name": rule.clinic.name,
            "clinic_address": rule.clinic.address,
            "date": str(appointment_date),
            "time": start_time_hhmm,
            "patient_name": patient.full_name,
            "patient_phone": patient.phone,
        },
    }


def get_patient_bookings(session: Session, patient_phone: str) -> dict:
    records = (
        session.execute(
            select(Appointment)
            .join(Appointment.patient)
            .join(Appointment.doctor)
            .join(Appointment.clinic)
            .where(Appointment.status == "booked", Patient.phone == patient_phone)
            .options(
                joinedload(Appointment.doctor),
                joinedload(Appointment.clinic),
                joinedload(Appointment.patient),
            )
            .order_by(Appointment.appointment_date.asc(), Appointment.start_time.asc())
        )
        .scalars()
        .all()
    )

    items = [
        {
            "booking_id": row.id,
            "doctor_name": row.doctor.full_name,
            "specialty": row.doctor.specialty,
            "clinic_name": row.clinic.name,
            "clinic_address": row.clinic.address,
            "date": str(row.appointment_date),
            "time": format_time_hhmm(row.start_time),
            "patient_name": row.patient.full_name,
            "patient_phone": row.patient.phone,
        }
        for row in records
    ]

    return {
        "ok": True,
        "total": len(items),
        "bookings": items,
        "message": "تم جلب المواعيد بنجاح" if items else "لا يوجد مواعيد محجوزة لهذا المستخدم",
    }


def upsert_schedule_rule(
    session: Session,
    doctor_id: int,
    clinic_id: int,
    weekday: int,
    start_time_hhmm: str,
    end_time_hhmm: str,
    slot_minutes: int,
    is_working_day: bool,
) -> dict:
    doctor = session.get(Doctor, doctor_id)
    if doctor is None:
        return {"ok": False, "message": "الطبيب غير موجود"}

    clinic = session.get(Clinic, clinic_id)
    if clinic is None:
        return {"ok": False, "message": "العيادة غير موجودة"}

    try:
        start_time = parse_time_hhmm(start_time_hhmm)
        end_time = parse_time_hhmm(end_time_hhmm)
    except ValueError:
        return {"ok": False, "message": "صيغة الوقت غير صحيحة، استخدم HH:MM"}

    if is_working_day and end_time <= start_time:
        return {"ok": False, "message": "وقت النهاية يجب أن يكون بعد وقت البداية"}

    rule = session.execute(
        select(DoctorAvailabilityRule).where(
            DoctorAvailabilityRule.doctor_id == doctor_id,
            DoctorAvailabilityRule.weekday == weekday,
        )
    ).scalar_one_or_none()

    if rule is None:
        rule = DoctorAvailabilityRule(
            doctor_id=doctor_id,
            clinic_id=clinic_id,
            weekday=weekday,
            start_time=start_time,
            end_time=end_time,
            slot_minutes=slot_minutes,
            is_working_day=is_working_day,
        )
        session.add(rule)
    else:
        rule.clinic_id = clinic_id
        rule.start_time = start_time
        rule.end_time = end_time
        rule.slot_minutes = slot_minutes
        rule.is_working_day = is_working_day

    session.flush()
    return {
        "ok": True,
        "message": "تم تحديث دوام الطبيب بنجاح",
        "rule": {
            "doctor_id": doctor_id,
            "weekday": weekday,
            "weekday_ar": weekday_label_ar(weekday),
            "clinic_id": clinic_id,
            "start_time": start_time_hhmm,
            "end_time": end_time_hhmm,
            "slot_minutes": slot_minutes,
            "is_working_day": is_working_day,
        },
    }
