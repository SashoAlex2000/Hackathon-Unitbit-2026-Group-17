"""Pydantic schemas: what the API accepts and returns.

This is where the trust boundary is enforced: everything coming from the browser is
validated here, independently of any checks in the frontend.
"""

from datetime import datetime, time
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, field_serializer, field_validator, model_validator

from app.enums import ExportFormat, HelpReason, PensionerStatus, Weekday
from app.schemas.user import UserSummary


class ScheduleSlot(BaseModel):
    """A weekly time slot when the pensioner is free and accepts visits."""

    model_config = ConfigDict(extra="forbid")

    day: Weekday
    start: time = Field(description='"HH:MM"', examples=["10:00"])
    end: time = Field(description='"HH:MM"', examples=["12:00"])

    @field_validator("start", "end")
    @classmethod
    def whole_minutes_without_timezone(cls, value: time) -> time:
        if value.second or value.microsecond or value.tzinfo is not None:
            raise ValueError('time must be "HH:MM" (no seconds, no time zone)')
        return value

    @model_validator(mode="after")
    def start_before_end(self) -> "ScheduleSlot":
        if self.start >= self.end:
            raise ValueError("start must be before end")
        return self

    @field_serializer("start", "end")
    def as_hours_and_minutes(self, value: time) -> str:
        return value.strftime("%H:%M")


class PensionerIn(BaseModel):
    """Request body for creating (POST) and fully replacing (PUT) a pensioner.

    `status`, `id`, `created_by`, `updated_by` and the timestamps are set by the server:
    sending them is a 422 error.
    """

    # extra="forbid": unknown fields are rejected (422), not silently ignored.
    # str_strip_whitespace: trim spaces, so "   " fails the min_length=1 check.
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    full_name: str = Field(min_length=1, max_length=200)
    address: str = Field(min_length=1, max_length=300)
    city: str = Field(min_length=1, max_length=100)
    phone: str | None = Field(
        default=None,
        max_length=30,
        pattern=r"^[0-9+()\- ]+$",
        description="Digits, spaces and + - ( ) only",
    )
    help_reasons: list[HelpReason] = Field(min_length=1, description="At least one, no duplicates")
    schedule: list[ScheduleSlot] = Field(
        default_factory=list, description="Empty list = not specified yet. No overlapping slots on the same day."
    )
    notes: str | None = Field(default=None, max_length=2000)
    consent_given: bool

    @field_validator("phone", "notes", mode="before")
    @classmethod
    def blank_to_none(cls, value: Any) -> Any:
        if isinstance(value, str) and not value.strip():
            return None
        return value

    @field_validator("help_reasons")
    @classmethod
    def no_duplicate_reasons(cls, reasons: list[HelpReason]) -> list[HelpReason]:
        if len(set(reasons)) != len(reasons):
            raise ValueError("help_reasons must not contain duplicates")
        return reasons

    @field_validator("schedule")
    @classmethod
    def no_overlapping_slots(cls, slots: list[ScheduleSlot]) -> list[ScheduleSlot]:
        # Sort by day and start; then two slots overlap if the next one starts before the previous ends.
        # Slots that only touch (10:00-12:00 and 12:00-14:00) are allowed.
        ordered = sorted(slots, key=lambda slot: (slot.day, slot.start))
        for previous, current in zip(ordered, ordered[1:]):
            if current.day == previous.day and current.start < previous.end:
                raise ValueError(
                    f"overlapping slots on {current.day}: "
                    f"{previous.start:%H:%M}-{previous.end:%H:%M} and {current.start:%H:%M}-{current.end:%H:%M}"
                )
        return slots


class PensionerOut(BaseModel):
    """A pensioner as returned by the API."""

    # from_attributes: build it directly from a SQLAlchemy Pensioner object.
    model_config = ConfigDict(from_attributes=True)

    id: int
    full_name: str
    address: str
    city: str
    phone: str | None
    help_reasons: list[HelpReason]
    schedule: list[ScheduleSlot]
    notes: str | None
    consent_given: bool
    status: PensionerStatus
    created_by: UserSummary
    updated_by: UserSummary
    created_at: datetime
    updated_at: datetime


class PensionerFilters(BaseModel):
    """Query parameters of the list (and later the export). All optional; blank values are ignored."""

    model_config = ConfigDict(str_strip_whitespace=True)

    city: str | None = Field(default=None, max_length=100, description="Exact match, case-insensitive")
    help_reason: HelpReason | None = Field(default=None, description="Records that include this reason")
    status: PensionerStatus | None = None
    q: str | None = Field(default=None, max_length=200, description="Part of the name, case-insensitive")

    @model_validator(mode="before")
    @classmethod
    def drop_blank_values(cls, data: Any) -> Any:
        # "?city=&q=" (what a form sends when a filter is left empty) means "no filter".
        if isinstance(data, dict):
            return {key: value for key, value in data.items() if not (isinstance(value, str) and not value.strip())}
        return data


class ExportParams(PensionerFilters):
    """Query parameters of POST /api/export: the list filters plus the file format.

    No filters = all records, whatever their status or consent.
    """

    format: ExportFormat = Field(default=ExportFormat.XLSX, description="xlsx (for people) or csv (for other systems)")
