"""HTTP layer for pensioners: routes, status codes, request/response schemas.

No permission rules here: the service decides what the current user may see and do.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.db import get_db
from app.dependencies import CurrentUser, get_current_user
from app.models import Pensioner
from app.repositories.pensioner_repository import PensionerRepository
from app.schemas.pensioner import PensionerFilters, PensionerIn, PensionerOut
from app.services.pensioner_service import PensionerService

# dependencies=[...]: EVERY route below requires a valid login token (401 otherwise),
# so no route can be forgotten. The routes also take `current_user` to pass it to the service
# (FastAPI runs get_current_user only once per request).
router = APIRouter(prefix="/pensioners", tags=["pensioners"], dependencies=[Depends(get_current_user)])


def get_pensioner_service(db: Annotated[Session, Depends(get_db)]) -> PensionerService:
    return PensionerService(PensionerRepository(db))


Service = Annotated[PensionerService, Depends(get_pensioner_service)]


@router.get("", response_model=list[PensionerOut])
def list_pensioners(
    filters: Annotated[PensionerFilters, Query()], service: Service, current_user: CurrentUser
) -> list[Pensioner]:
    """Staff: all records. Volunteers: only the records they created."""
    return service.list_pensioners(filters, current_user)


@router.get("/{pensioner_id}", response_model=PensionerOut)
def get_pensioner(pensioner_id: int, service: Service, current_user: CurrentUser) -> Pensioner:
    """404 if it doesn't exist, or if it's another volunteer's record."""
    return service.get_pensioner(pensioner_id, current_user)


@router.post("", response_model=PensionerOut, status_code=status.HTTP_201_CREATED)
def create_pensioner(data: PensionerIn, service: Service, current_user: CurrentUser) -> Pensioner:
    return service.create_pensioner(data, current_user)


@router.put("/{pensioner_id}", response_model=PensionerOut)
def update_pensioner(pensioner_id: int, data: PensionerIn, service: Service, current_user: CurrentUser) -> Pensioner:
    """404 if it doesn't exist, or if it's another volunteer's record."""
    return service.update_pensioner(pensioner_id, data, current_user)


@router.delete("/{pensioner_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_pensioner(pensioner_id: int, service: Service, current_user: CurrentUser) -> None:
    """Staff only (403 for volunteers). 404 if it doesn't exist."""
    service.delete_pensioner(pensioner_id, current_user)
