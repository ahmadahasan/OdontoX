from __future__ import annotations

from datetime import date

from pydantic import BaseModel, Field


class DoctorSummary(BaseModel):
    id: int
    full_name: str
    specialty: str


class ClinicPayload(BaseModel):
    id: int
    name: str
    address: str
    location_url: str | None = None


class DoctorProfile(BaseModel):
    id: int
    full_name: str
    specialty: str
    biography: str
    weekly_schedule: list[dict]


class AvailabilityRequest(BaseModel):
    doctor_id: int
    date: date


class BookingCreate(BaseModel):
    doctor_id: int
    patient_name: str = Field(min_length=2, max_length=120)
    patient_phone: str = Field(min_length=5, max_length=30)
    appointment_date: date
    start_time: str = Field(pattern=r"^\d{2}:\d{2}$")


class BookingChatCreate(BaseModel):
    doctor_name: str
    patient_name: str = Field(min_length=2, max_length=120)
    patient_phone: str = Field(min_length=5, max_length=30)
    appointment_date: date
    start_time: str = Field(pattern=r"^\d{2}:\d{2}$")


class AgentChatRequest(BaseModel):
    message: str = Field(min_length=1)
    patient_phone: str | None = None
    patient_name: str | None = None
    booking_grant_token: str | None = None
    patient_location: dict | None = None
    location_permission_state: str | None = None


class ScheduleUpsertRequest(BaseModel):
    clinic_id: int
    weekday: int = Field(ge=0, le=6)
    start_time: str = Field(pattern=r"^\d{2}:\d{2}$")
    end_time: str = Field(pattern=r"^\d{2}:\d{2}$")
    slot_minutes: int = Field(default=30, ge=15, le=120)
    is_working_day: bool = True
