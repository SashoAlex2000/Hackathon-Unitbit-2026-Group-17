"""Business rules of the export.

- Staff only (403 for volunteers, checked first).
- Always ALL records matching the filters, whatever their status or consent: different partner
  NGOs can ask for the same records, and consent is gathered by the partners themselves.
- The exported records are marked as "exported" (status = "has been sent at least once").
  The file is built BEFORE marking, so if building fails nothing is marked.
"""

from dataclasses import dataclass
from datetime import UTC, datetime

from app.enums import ExportFormat
from app.models import User
from app.repositories.pensioner_repository import PensionerRepository
from app.schemas.pensioner import ExportParams
from app.services.errors import NotFoundError, PermissionDeniedError
from app.services.export_file import export_rows, to_csv, to_xlsx

MEDIA_TYPES = {
    ExportFormat.XLSX: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ExportFormat.CSV: "text/csv; charset=utf-8",
}


@dataclass(frozen=True)
class ExportFile:
    content: bytes
    filename: str
    media_type: str
    count: int


class ExportService:
    def __init__(self, repository: PensionerRepository) -> None:
        self.repository = repository

    def export(self, params: ExportParams, user: User) -> ExportFile:
        if not user.is_staff:
            raise PermissionDeniedError("Only staff can export")
        filters = params.model_dump(mode="json", exclude={"format"})
        pensioners = self.repository.find(**filters)
        if not pensioners:
            raise NotFoundError("No records match these filters")

        rows = export_rows(pensioners)
        content = to_xlsx(rows) if params.format == ExportFormat.XLSX else to_csv(rows)
        self.repository.mark_exported([p.id for p in pensioners])

        # UTC, because the container has no time zone data; "UTC" in the name says so.
        timestamp = datetime.now(UTC).strftime("%Y-%m-%d-%H%M")
        return ExportFile(
            content=content,
            filename=f"pomogni-export-{timestamp}-UTC.{params.format.value}",
            media_type=MEDIA_TYPES[params.format],
            count=len(pensioners),
        )
