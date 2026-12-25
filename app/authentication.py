import os, secrets
from typing import Annotated
from uuid import UUID

from fastapi import Depends, HTTPException
from mre_auth.authentication import BearerToken, LoggedInAccountId
from mre_auth.database import DatabaseConnection

from app.services import projects, service_keys
from app.services.projects import OpenProject


def check_service_key(service_key: BearerToken, connection: DatabaseConnection) -> OpenProject:
    project = projects.open_project(connection, service_key)

    if project is None:
        raise HTTPException(401, "The service key is wrong.")

    return project


def check_deleting_service_key(
    service_key: BearerToken,
    project: Annotated[OpenProject, Depends(check_service_key)],
    connection: DatabaseConnection,
) -> OpenProject:
    if not service_keys.can_delete_items(connection, service_key):
        raise HTTPException(403, "This service key can only add items.")

    return project


def check_cron_secret(token: BearerToken) -> None:
    cron_secret = os.environ.get("CRON_SECRET")

    if not cron_secret or not secrets.compare_digest(token.encode(), cron_secret.encode()):
        raise HTTPException(401, "The cron secret is wrong or not set.")


def check_project_owner(
    project_id: UUID,
    account_id: LoggedInAccountId,
    connection: DatabaseConnection,
) -> OpenProject:
    project = projects.open_owned_project(connection, account_id, project_id)

    if project is None:
        raise HTTPException(404, "You have no project with this ID.")

    return project


ServiceKeyProject = Annotated[OpenProject, Depends(check_service_key)]
DeletingServiceKeyProject = Annotated[OpenProject, Depends(check_deleting_service_key)]
OwnedProject = Annotated[OpenProject, Depends(check_project_owner)]
