from __future__ import annotations

from sqlalchemy import select

from .db import get_session
from .models import Clinic, Doctor
from .service import init_schema, upsert_schedule_rule


def _get_or_create_clinic(session, name: str, address: str, location_url: str) -> Clinic:
    clinic = session.execute(select(Clinic).where(Clinic.name == name)).scalar_one_or_none()
    if clinic:
        clinic.address = address
        clinic.location_url = location_url
        return clinic

    clinic = Clinic(name=name, address=address, location_url=location_url)
    session.add(clinic)
    session.flush()
    return clinic


def _get_or_create_doctor(session, full_name: str, specialty: str, biography: str) -> Doctor:
    doctor = session.execute(select(Doctor).where(Doctor.full_name == full_name)).scalar_one_or_none()
    if doctor:
        doctor.specialty = specialty
        doctor.biography = biography
        doctor.is_active = True
        return doctor

    doctor = Doctor(full_name=full_name, specialty=specialty, biography=biography, is_active=True)
    session.add(doctor)
    session.flush()
    return doctor


def seed_data() -> None:
    init_schema()

    with get_session() as session:
        clinic_main = _get_or_create_clinic(
            session,
            name="عيادة الابتسامة الرئيسية",
            address="عمان - شارع المدينة الطبية",
            location_url="https://maps.google.com/?q=Amman+Medical+Street",
        )
        clinic_north = _get_or_create_clinic(
            session,
            name="عيادة الشمال التخصصية",
            address="اربد - شارع الجامعة",
            location_url="https://maps.google.com/?q=Irbid+University+Street",
        )

        dr_ahmad = _get_or_create_doctor(
            session,
            full_name="د. أحمد الخطيب",
            specialty="تقويم الأسنان",
            biography="استشاري تقويم أسنان بخبرة 12 سنة في علاج سوء الإطباق وتصحيح الابتسامة.",
        )
        dr_lina = _get_or_create_doctor(
            session,
            full_name="د. لينا السالم",
            specialty="جراحة الفم والأسنان",
            biography="اختصاص جراحة الفم والأسنان وزراعة الأسنان مع خبرة في الحالات المعقدة.",
        )
        dr_tareq = _get_or_create_doctor(
            session,
            full_name="د. طارق العبدالله",
            specialty="علاج عصب وجذور",
            biography="اختصاص علاج جذور الأسنان وحالات الألم الحاد مع متابعة دقيقة طويلة الأمد.",
        )

        # د. أحمد: السبت-الأربعاء 09:00-17:00، الخميس 09:00-15:00، الجمعة عطلة
        for day in [6, 0, 1, 2, 3]:
            upsert_schedule_rule(session, dr_ahmad.id, clinic_main.id, day, "09:00", "17:00", 30, True)
        upsert_schedule_rule(session, dr_ahmad.id, clinic_main.id, 4, "09:00", "15:00", 30, True)
        upsert_schedule_rule(session, dr_ahmad.id, clinic_main.id, 5, "09:00", "09:30", 30, False)

        # د. لينا: الأحد-الخميس 10:00-18:00، السبت 10:00-14:00، الجمعة عطلة
        for day in [0, 1, 2, 3, 4]:
            upsert_schedule_rule(session, dr_lina.id, clinic_north.id, day, "10:00", "18:00", 30, True)
        upsert_schedule_rule(session, dr_lina.id, clinic_north.id, 6, "10:00", "14:00", 30, True)
        upsert_schedule_rule(session, dr_lina.id, clinic_north.id, 5, "10:00", "10:30", 30, False)

        # د. طارق: السبت-الخميس 08:30-16:30، الجمعة عطلة
        for day in [6, 0, 1, 2, 3, 4]:
            upsert_schedule_rule(session, dr_tareq.id, clinic_main.id, day, "08:30", "16:30", 30, True)
        upsert_schedule_rule(session, dr_tareq.id, clinic_main.id, 5, "08:30", "09:00", 30, False)

    print("Demo data seeded successfully.")


if __name__ == "__main__":
    seed_data()
