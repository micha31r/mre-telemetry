from uuid import UUID

from fastapi import APIRouter, HTTPException
from shared_library.authentication import LoggedInAccountId
from shared_library.database import DatabaseConnection

from app.schemas import CreateProjectRequest, Project, ProjectList
from app.services import projects


router = APIRouter()


@router.post("/v1/projects", status_code=201)
def create_project(
    request: CreateProjectRequest,
    account_id: LoggedInAccountId,
    connection: DatabaseConnection,
) -> Project:
    return projects.create_project(connection, account_id, request.name, request.encryption)


@router.get("/v1/projects")
def list_projects(account_id: LoggedInAccountId, connection: DatabaseConnection) -> ProjectList:
    return ProjectList(projects=projects.list_projects(connection, account_id))


@router.delete("/v1/projects/{project_id}", status_code=204)
def delete_project(
    project_id: UUID,
    account_id: LoggedInAccountId,
    connection: DatabaseConnection,
) -> None:
    if not projects.delete_project(connection, account_id, project_id):
        raise HTTPException(404, "You have no project with this ID.")
