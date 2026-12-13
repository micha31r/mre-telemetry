import os, secrets
from typing import Annotated
from uuid import UUID

from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.database import DatabaseConnection
from app.services import accounts, projects
from app.services.projects import OpenProject


BearerCredentials = Annotated[
    HTTPAuthorizationCredentials | None,
    Depends(HTTPBearer(auto_error=False)),
]


def read_bearer_token(credentials: BearerCredentials) -> str:
    if credentials is None:
        raise HTTPException(401, "Send a key as Authorization: Bearer <key>.")

    return credentials.credentials


BearerToken = Annotated[str, Depends(read_bearer_token)]


def check_session(session_token: BearerToken, connection: DatabaseConnection) -> UUID:
    account_id = accounts.find_account_id(connection, session_token)

    if account_id is None:
        raise HTTPException(401, "The session token is wrong or has expired.")

    return account_id


def check_service_key(service_key: BearerToken, connection: DatabaseConnection) -> OpenProject:
    project = projects.open_project(connection, service_key)

    if project is None:
        raise HTTPException(401, "The service key is wrong.")

    return project


def check_cron_secret(token: BearerToken) -> None:
    cron_secret = os.environ.get("CRON_SECRET")

    if not cron_secret or not secrets.compare_digest(token.encode(), cron_secret.encode()):
        raise HTTPException(401, "The cron secret is wrong or not set.")


LoggedInAccountId = Annotated[UUID, Depends(check_session)]
ServiceKeyProject = Annotated[OpenProject, Depends(check_service_key)]
