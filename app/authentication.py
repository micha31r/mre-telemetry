import os, secrets
from typing import Annotated

from fastapi import Depends, HTTPException
from shared_library.authentication import BearerToken
from shared_library.database import DatabaseConnection

from app.services import projects
from app.services.projects import OpenProject


def check_service_key(service_key: BearerToken, connection: DatabaseConnection) -> OpenProject:
    project = projects.open_project(connection, service_key)

    if project is None:
        raise HTTPException(401, "The service key is wrong.")

    return project


def check_cron_secret(token: BearerToken) -> None:
    cron_secret = os.environ.get("CRON_SECRET")

    if not cron_secret or not secrets.compare_digest(token.encode(), cron_secret.encode()):
        raise HTTPException(401, "The cron secret is wrong or not set.")


ServiceKeyProject = Annotated[OpenProject, Depends(check_service_key)]
