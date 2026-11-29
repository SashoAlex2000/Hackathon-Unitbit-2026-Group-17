"""Business rules for pensioners, including who may see and change what.

Permissions (all enforced here, whatever the frontend shows):
| Action            | volunteer                       | staff |
| create            | yes                             | yes   |
| list, view, edit  | only their own (created_by=me)  | all   |
| change consent    | no (403)                        | yes   |
| delete            | no (403)                        | yes   |

The export has its own service (export_service.py). The service only talks to the repository,
so it can be tested with a fake repository.
"""

from app.enums import PensionerStatus
from app.models import Pensioner, User
from app.repositories.pensioner_repository import PensionerRepository
from app.schemas.pensioner import PensionerFilters, PensionerIn
from app.services.errors import NotFoundError, PermissionDeniedError


class PensionerService:
    def __init__(self, repository: PensionerRepository) -> None:
        self.repository = repository

    def list_pensioners(self, filters: PensionerFilters, user: User) -> list[Pensioner]:
        # Volunteers get only the records they created (filtered in the SQL query); staff get all.
        owner_id = None if user.is_staff else user.id
        return self.repository.find(**filters.model_dump(mode="json"), owner_id=owner_id)

    def get_pensioner(self, pensioner_id: int, user: User) -> Pensioner:
        pensioner = self.repository.get(pensioner_id)
        # Another volunteer's record gets the SAME 404 as a missing one, so record ids can't be probed.
        if pensioner is None or not _can_see(user, pensioner):
            raise NotFoundError("Pensioner not found")
        return pensioner

    def create_pensioner(self, data: PensionerIn, user: User) -> Pensioner:
        _check_consent_change(user, current=False, requested=data.consent_given)
        # Every new record starts as "new"; only the export changes it.
        # created_by / updated_by come from the logged-in user, never from the request.
        pensioner = Pensioner(
            **_to_columns(data), status=PensionerStatus.NEW, created_by=user, updated_by=user
        )
        return self.repository.add(pensioner)

    def update_pensioner(self, pensioner_id: int, data: PensionerIn, user: User) -> Pensioner:
        pensioner = self.get_pensioner(pensioner_id, user)  # 404 if the user may not see it
        _check_consent_change(user, current=pensioner.consent_given, requested=data.consent_given)
        for column, value in _to_columns(data).items():
            setattr(pensioner, column, value)
        pensioner.updated_by = user  # created_by stays: the volunteer keeps seeing their record
        return self.repository.save(pensioner)

    def delete_pensioner(self, pensioner_id: int, user: User) -> None:
        # The role is checked BEFORE looking up the record, so this 403 doesn't reveal whether the id exists.
        if not user.is_staff:
            raise PermissionDeniedError("Only staff can delete records")
        pensioner = self.get_pensioner(pensioner_id, user)
        self.repository.delete(pensioner)


def _can_see(user: User, pensioner: Pensioner) -> bool:
    return user.is_staff or pensioner.created_by_id == user.id


def _check_consent_change(user: User, *, current: bool, requested: bool) -> None:
    """Consent is gathered by the partner NGOs and reported to our law department, so only staff
    record it. A volunteer must send the current value (False for a new record), otherwise 403."""
    if requested != current and not user.is_staff:
        raise PermissionDeniedError("Only staff can change consent")


def _to_columns(data: PensionerIn) -> dict:
    """Schema → column values. mode="json" turns enums into plain strings and times into "HH:MM",
    which is what the ARRAY and JSONB columns store."""
    return data.model_dump(mode="json")
