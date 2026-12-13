import os, psycopg, secrets
from collections.abc import Iterator
from typing import Annotated
from uuid import UUID

from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from psycopg import Connection
from psycopg.rows import DictRow, dict_row

from telemetry import accounts, items, projects, service_keys
from telemetry.api_schemas import (
    AddItemsRequest,
    CreatedSession,
    CreateProjectRequest,
    DeletedItems,
    FindItemsRequest,
    FoundItems,
    GeneratedServiceKey,
    GenerateServiceKeyRequest,
    ItemFilters,
    LogInRequest,
    Project,
    ProjectList,
    ServiceKeyList,
    SignUpRequest,
    StoredItems,
)
from telemetry.projects import OpenProject


app = FastAPI(title="Telemetry")


@app.exception_handler(RequestValidationError)
def report_bad_input(request: Request, error: RequestValidationError) -> JSONResponse:
    """
    Return where the input is wrong and why, without the input itself. It can hold
    a password or private details.
    """
    problems = []

    for problem in error.errors():
        location_and_reason = {
            "loc": problem["loc"],
            "msg": problem["msg"],
        }
        problems.append(location_and_reason)

    return JSONResponse({"detail": problems}, status_code=422)


def open_connection() -> Iterator[Connection[DictRow]]:
    """
    Open a connection for one request, which commits unless the request fails.

    Prepared statements are off, because a pooled Postgres URL can send each
    transaction to a different server connection.
    """

    with psycopg.connect(
        os.environ["DATABASE_URL"],
        prepare_threshold=None,
        row_factory=dict_row,
    ) as connection:
        yield connection


# The function scope commits before the response is sent, so a client is told of
# success only after its data is saved.
DatabaseConnection = Annotated[
    Connection[DictRow],
    Depends(open_connection, scope="function"),
]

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


@app.post("/v1/signup", status_code=204)
def sign_up(request: SignUpRequest, connection: DatabaseConnection) -> None:
    if not accounts.sign_up(connection, request.email, request.password):
        raise HTTPException(409, "This email already has an account.")


@app.post("/v1/login")
def log_in(request: LogInRequest, connection: DatabaseConnection) -> CreatedSession:
    session_token = accounts.log_in(connection, request.email, request.password)

    if session_token is None:
        raise HTTPException(401, "The email or password is wrong.")

    return CreatedSession(session_token=session_token)


@app.post("/v1/logout", status_code=204, dependencies=[Depends(check_session)])
def log_out(session_token: BearerToken, connection: DatabaseConnection) -> None:
    accounts.log_out(connection, session_token)


@app.post("/v1/projects", status_code=201)
def create_project(
    request: CreateProjectRequest,
    account_id: LoggedInAccountId,
    connection: DatabaseConnection,
) -> Project:
    return projects.create_project(connection, account_id, request.name, request.encryption)


@app.get("/v1/projects")
def list_projects(account_id: LoggedInAccountId, connection: DatabaseConnection) -> ProjectList:
    return ProjectList(projects=projects.list_projects(connection, account_id))


@app.delete("/v1/projects/{project_id}", status_code=204)
def delete_project(
    project_id: UUID,
    account_id: LoggedInAccountId,
    connection: DatabaseConnection,
) -> None:
    if not projects.delete_project(connection, account_id, project_id):
        raise HTTPException(404, "You have no project with this ID.")


@app.post("/v1/keys/generate", status_code=201)
def generate_service_key(
    request: GenerateServiceKeyRequest,
    account_id: LoggedInAccountId,
    connection: DatabaseConnection,
) -> GeneratedServiceKey:
    generated_key = service_keys.generate_service_key(
        connection,
        account_id,
        request.project_id,
        request.name,
    )

    if generated_key is None:
        raise HTTPException(404, "You have no project with this ID.")

    return generated_key


@app.get("/v1/keys")
def list_service_keys(
    account_id: LoggedInAccountId,
    connection: DatabaseConnection,
) -> ServiceKeyList:
    return ServiceKeyList(keys=service_keys.list_service_keys(connection, account_id))


@app.delete("/v1/keys/{key_id}", status_code=204)
def delete_service_key(
    key_id: UUID,
    account_id: LoggedInAccountId,
    connection: DatabaseConnection,
) -> None:
    if not service_keys.delete_service_key(connection, account_id, key_id):
        raise HTTPException(404, "You have no service key with this ID.")


@app.post("/v1/items", status_code=201)
def add_items(
    request: AddItemsRequest,
    project: ServiceKeyProject,
    connection: DatabaseConnection,
) -> StoredItems:
    items.add_items(connection, project, request.items)
    return StoredItems(stored=len(request.items))


@app.get("/v1/items")
def find_items(
    request: Annotated[FindItemsRequest, Query()],
    project: ServiceKeyProject,
    connection: DatabaseConnection,
) -> FoundItems:
    return items.find_items(connection, project, request)


@app.delete("/v1/items")
def delete_items(
    filters: Annotated[ItemFilters, Query()],
    project: ServiceKeyProject,
    connection: DatabaseConnection,
) -> DeletedItems:
    if not filters.model_fields_set:
        raise HTTPException(422, "Send at least one filter.")

    return DeletedItems(deleted=items.delete_items(connection, project, filters))


# Vercel's scheduler can only send GET requests.
@app.get("/v1/delete_expired_items", dependencies=[Depends(check_cron_secret)])
def delete_expired_items(connection: DatabaseConnection) -> DeletedItems:
    return DeletedItems(deleted=items.delete_expired_items(connection))
