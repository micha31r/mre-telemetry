from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from mre_auth.database import DatabaseConnection

from app.authentication import (
    DeletingServiceKeyProject,
    OwnedProject,
    ServiceKeyProject,
    check_cron_secret,
)
from app.schemas import (
    AddItemsRequest,
    DeletedItems,
    FindItemsRequest,
    FoundItems,
    ItemFilters,
    StoredItems,
    Summary,
    SummaryRequest,
)
from app.services import items


router = APIRouter()


def check_has_filter(filters: Annotated[ItemFilters, Query()]) -> ItemFilters:
    if not filters.model_fields_set:
        raise HTTPException(422, "Send at least one filter.")

    return filters


# Without a filter, a request would delete every item of the project.
DeleteFilters = Annotated[ItemFilters, Depends(check_has_filter)]


@router.post("/v1/items", status_code=201)
def add_items(
    request: AddItemsRequest,
    project: ServiceKeyProject,
    connection: DatabaseConnection,
) -> StoredItems:
    items.add_items(connection, project, request.items)
    return StoredItems(stored=len(request.items))


# No service key can read items, so a leaked one does not show them.
@router.delete("/v1/items")
def delete_items(
    filters: DeleteFilters,
    project: DeletingServiceKeyProject,
    connection: DatabaseConnection,
) -> DeletedItems:
    return DeletedItems(deleted=items.delete_items(connection, project, filters))


# The owner of a project reaches its items with their login, such as from the website.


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
    filters: DeleteFilters,
    project: OwnedProject,
    connection: DatabaseConnection,
) -> DeletedItems:
    return DeletedItems(deleted=items.delete_items(connection, project, filters))


@router.get("/v1/projects/{project_id}/summary")
def summarise_project_items(
    request: Annotated[SummaryRequest, Query()],
    project: OwnedProject,
    connection: DatabaseConnection,
) -> Summary:
    return items.summarise_items(connection, project.id, request)


# Vercel's scheduler can only send GET requests.
@router.get("/v1/delete_expired_items", dependencies=[Depends(check_cron_secret)])
def delete_expired_items(connection: DatabaseConnection) -> DeletedItems:
    return DeletedItems(deleted=items.delete_expired_items(connection))
