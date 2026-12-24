from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from mre_auth.database import DatabaseConnection

from app.authentication import OwnedProject, ServiceKeyProject, check_cron_secret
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


# The same requests for the project's owner, who is logged in, such as from a
# dashboard. Apps use the ones above, with a service key.


@router.post("/v1/projects/{project_id}/items", status_code=201)
def add_project_items(
    request: AddItemsRequest,
    project: OwnedProject,
    connection: DatabaseConnection,
) -> StoredItems:
    items.add_items(connection, project, request.items)
    return StoredItems(stored=len(request.items))


@router.get("/v1/projects/{project_id}/items")
def find_project_items(
    request: Annotated[FindItemsRequest, Query()],
    project: OwnedProject,
    connection: DatabaseConnection,
) -> FoundItems:
    return items.find_items(connection, project, request)


@router.delete("/v1/projects/{project_id}/items")
def delete_project_items(
    filters: Annotated[ItemFilters, Query()],
    project: OwnedProject,
    connection: DatabaseConnection,
) -> DeletedItems:
    if not filters.model_fields_set:
        raise HTTPException(422, "Send at least one filter.")

    return DeletedItems(deleted=items.delete_items(connection, project, filters))


# Vercel's scheduler can only send GET requests.
@router.get("/v1/delete_expired_items", dependencies=[Depends(check_cron_secret)])
def delete_expired_items(connection: DatabaseConnection) -> DeletedItems:
    return DeletedItems(deleted=items.delete_expired_items(connection))
