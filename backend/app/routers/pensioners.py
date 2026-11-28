"""HTTP layer for pensioners: routes, status codes, request/response schemas."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Pensioner
from app.repositories.pensioner_repository import PensionerRepository
from app.schemas.pensioner import PensionerFilters, PensionerIn, PensionerOut
from app.services.pensioner_service import PensionerService

# Step 4 adds login here, for every route at once: APIRouter(..., dependencies=[Depends(get_current_user)])
router = APIRouter(prefix="/pensioners", tags=["pensioners"])


def get_pensioner_service(db: Annotated[Session, Depends(get_db)]) -> PensionerService:
    return PensionerService(PensionerRepository(db))


Service = Annotated[PensionerService, Depends(get_pensioner_service)]


@router.get("", response_model=list[PensionerOut])
def list_pensioners(filters: Annotated[PensionerFilters, Query()], service: Service) -> list[Pensioner]:
    return service.list_pensioners(filters)


@router.get("/{pensioner_id}", response_model=PensionerOut)
def get_pensioner(pensioner_id: int, service: Service) -> Pensioner:
    return service.get_pensioner(pensioner_id)


@router.post("", response_model=PensionerOut, status_code=status.HTTP_201_CREATED)
def create_pensioner(data: PensionerIn, service: Service) -> Pensioner:
    return service.create_pensioner(data)


@router.put("/{pensioner_id}", response_model=PensionerOut)
def update_pensioner(pensioner_id: int, data: PensionerIn, service: Service) -> Pensioner:
    return service.update_pensioner(pensioner_id, data)


@router.delete("/{pensioner_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_pensioner(pensioner_id: int, service: Service) -> None:
    service.delete_pensioner(pensioner_id)
