"""Business rules for pensioners.

Thin for now. Ownership checks (step 5) and export/consent rules (step 6) are added here.
The service only talks to the repository, so it can be tested later with a fake repository.
"""

from app.enums import PensionerStatus
from app.models import Pensioner
from app.repositories.pensioner_repository import PensionerRepository
from app.schemas.pensioner import PensionerFilters, PensionerIn
from app.services.errors import NotFoundError


class PensionerService:
    def __init__(self, repository: PensionerRepository) -> None:
        self.repository = repository

    def list_pensioners(self, filters: PensionerFilters) -> list[Pensioner]:
        return self.repository.find(**filters.model_dump(mode="json"))

    def get_pensioner(self, pensioner_id: int) -> Pensioner:
        pensioner = self.repository.get(pensioner_id)
        if pensioner is None:
            raise NotFoundError("Pensioner not found")
        return pensioner

    def create_pensioner(self, data: PensionerIn) -> Pensioner:
        # Every new record starts as "new"; only the export (step 6) changes it.
        pensioner = Pensioner(**_to_columns(data), status=PensionerStatus.NEW)
        return self.repository.add(pensioner)

    def update_pensioner(self, pensioner_id: int, data: PensionerIn) -> Pensioner:
        pensioner = self.get_pensioner(pensioner_id)
        for column, value in _to_columns(data).items():
            setattr(pensioner, column, value)
        return self.repository.save(pensioner)

    def delete_pensioner(self, pensioner_id: int) -> None:
        pensioner = self.get_pensioner(pensioner_id)
        self.repository.delete(pensioner)


def _to_columns(data: PensionerIn) -> dict:
    """Schema → column values. mode="json" turns enums into plain strings and times into "HH:MM",
    which is what the ARRAY and JSONB columns store."""
    return data.model_dump(mode="json")
