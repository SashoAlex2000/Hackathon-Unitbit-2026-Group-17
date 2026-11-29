"""HTTP layer for the export: query parameters in, file download out."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from app.db import get_db
from app.dependencies import CurrentUser, get_current_user
from app.repositories.pensioner_repository import PensionerRepository
from app.schemas.pensioner import ExportParams
from app.services.export_service import MEDIA_TYPES, ExportService

router = APIRouter(prefix="/export", tags=["export"], dependencies=[Depends(get_current_user)])


def get_export_service(db: Annotated[Session, Depends(get_db)]) -> ExportService:
    return ExportService(PensionerRepository(db))


@router.post(
    "",
    response_class=Response,
    responses={
        200: {
            "description": "The export file. Header `X-Export-Count` = number of records.",
            "content": {media_type: {} for media_type in MEDIA_TYPES.values()},
        },
        403: {"description": "Only staff can export"},
        404: {"description": "No records match these filters"},
    },
)
def export(
    params: Annotated[ExportParams, Query()],
    service: Annotated[ExportService, Depends(get_export_service)],
    current_user: CurrentUser,
) -> Response:
    """Staff only. Downloads ALL records matching the filters (whatever their status or consent)
    and marks them as exported. POST, not GET, because it changes data."""
    file = service.export(params, current_user)
    return Response(
        content=file.content,
        media_type=file.media_type,
        headers={
            "Content-Disposition": f'attachment; filename="{file.filename}"',
            "X-Export-Count": str(file.count),
        },
    )
