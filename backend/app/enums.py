"""Fixed sets of values, shared by the models (tables) and the schemas (API).

StrEnum members behave like plain strings, so they compare equal to "company", "new", etc.
"""

from enum import StrEnum


class HelpReason(StrEnum):
    COMPANY = "company"
    SHOPPING = "shopping"
    PREPARED_FOOD = "prepared_food"


class Weekday(StrEnum):
    MON = "mon"
    TUE = "tue"
    WED = "wed"
    THU = "thu"
    FRI = "fri"
    SAT = "sat"
    SUN = "sun"


class PensionerStatus(StrEnum):
    NEW = "new"
    EXPORTED = "exported"


class ExportFormat(StrEnum):
    XLSX = "xlsx"
    CSV = "csv"


class UserRole(StrEnum):
    VOLUNTEER = "volunteer"  # creates records; sees and edits only their own (step 5)
    STAFF = "staff"  # sees all records; can also delete and export (step 5)
