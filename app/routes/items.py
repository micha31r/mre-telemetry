from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from shared_library.database import DatabaseConnection

from app.authentication import ServiceKeyProject, check_cron_secret
from app.schemas import (
    AddItemsRequest,
    DeletedItems,
    FindItemsRequest,
    FoundItems,
    ItemFilters,
    StoredItems,
)
from app.services import items


router = APIRouter()


@router.post("/v1/items", status_code=201)
def add_items(
    request: AddItemsRequest,
    project: ServiceKeyProject,
    connection: DatabaseConnection,
) -> StoredItems:
    items.add_items(connection, project, request.items)
    return StoredItems(stored=len(request.items))


@router.get("/v1/items")
def find_items(
    request: Annotated[FindItemsRequest, Query()],
    project: ServiceKeyProject,
    connection: DatabaseConnection,
) -> FoundItems:
    return items.find_items(connection, project, request)


@router.delete("/v1/items")
def delete_items(
    filters: Annotated[ItemFilters, Query()],
    project: ServiceKeyProject,
    connection: DatabaseConnection,
) -> DeletedItems:
    if not filters.model_fields_set:
        raise HTTPException(422, "Send at least one filter.")

    return DeletedItems(deleted=items.delete_items(connection, project, filters))


# Vercel's scheduler can only send GET requests.
@router.get("/v1/delete_expired_items", dependencies=[Depends(check_cron_secret)])
def delete_expired_items(connection: DatabaseConnection) -> DeletedItems:
    return DeletedItems(deleted=items.delete_expired_items(connection))
