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
    query = select(Doctor).where(Doctor.is_active.is_(True)).order_by(Doctor.full_name.asc())
    if search:
        token = f"%{search.strip()}%"
        query = query.where(or_(Doctor.full_name.ilike(token), Doctor.specialty.ilike(token)))

    doctors = session.execute(query).scalars().all()
    return [
        {
            "id": doctor.id,
            "full_name": doctor.full_name,
            "specialty": doctor.specialty,
        }
        for doctor in doctors
    ]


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
                    "location_url": rule.clinic.location_url,
                },
            }
        )

    return {
        "id": doctor.id,
        "full_name": doctor.full_name,
        "specialty": doctor.specialty,
        "biography": doctor.biography,
        "weekly_schedule": weekly_schedule,
    }


def resolve_doctor_by_name(session: Session, doctor_name: str) -> Doctor | None:
    cleaned = doctor_name.strip()
    if not cleaned:
        return None

    exact = session.execute(
        select(Doctor).where(Doctor.full_name.ilike(cleaned), Doctor.is_active.is_(True))
    ).scalar_one_or_none()
    if exact:
        return exact

    token = f"%{cleaned}%"
    return session.execute(
        select(Doctor).where(Doctor.full_name.ilike(token), Doctor.is_active.is_(True))
    ).scalar_one_or_none()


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
