from __future__ import annotations

from datetime import date, datetime, time, timedelta

WEEKDAYS_AR = [
    "الأحد",
    "الاثنين",
    "الثلاثاء",
    "الأربعاء",
    "الخميس",
    "الجمعة",
    "السبت",
]


def date_to_weekday_index(target_date: date) -> int:
    # Python weekday: Monday=0..Sunday=6, we need Sunday=0..Saturday=6
    return (target_date.weekday() + 1) % 7


def weekday_label_ar(weekday_index: int) -> str:
    if weekday_index < 0 or weekday_index > 6:
        return "غير معروف"
    return WEEKDAYS_AR[weekday_index]


def parse_time_hhmm(raw: str) -> time:
    return datetime.strptime(raw, "%H:%M").time()


def format_time_hhmm(value: time) -> str:
    return value.strftime("%H:%M")


def generate_slots(start_time: time, end_time: time, slot_minutes: int = 30) -> list[time]:
    if slot_minutes <= 0:
        raise ValueError("slot_minutes must be positive")

    marker = datetime.combine(date.today(), start_time)
    end_marker = datetime.combine(date.today(), end_time)
    step = timedelta(minutes=slot_minutes)

    slots: list[time] = []
    while marker < end_marker:
        slots.append(marker.time())
        marker += step
    return slots
