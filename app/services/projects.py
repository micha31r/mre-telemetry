import base64
from dataclasses import dataclass
from uuid import UUID, uuid4

from mre_auth.settings import require_setting
from mre_auth.tokens import hash_token
from mre_encryption.core import Key, create_key
from psycopg import Connection
from psycopg.rows import DictRow

from app.schemas import Project


@dataclass
class OpenProject:
    id: UUID

    # None for a project without encryption.
    workspace_key: Key | None


def load_key(environment_variable: str) -> Key:
    return Key(base64.b64decode(require_setting(environment_variable)))


def get_workspace_key_context(project_id: UUID) -> str:
    return f"project:{project_id}"


def create_project(
    connection: Connection[DictRow],
    account_id: UUID,
    name: str,
    encryption: bool,
) -> Project:
    project_id = uuid4()
    encrypted_workspace_key = None

    if encryption:
        master_key = load_key("TELEMETRY_MASTER_KEY")
        context = get_workspace_key_context(project_id)
        encrypted_workspace_key = master_key.encrypt(create_key().raw_bytes, context)

    connection.execute(
        """
        INSERT INTO projects (id, account_id, name, encrypted_workspace_key)
        VALUES (%s, %s, %s, %s)
        """,
        [
            project_id,
            account_id,
            name,
            encrypted_workspace_key,
        ],
    )
    return Project(id=project_id, name=name, encryption=encryption)


def list_projects(connection: Connection[DictRow], account_id: UUID) -> list[Project]:
    rows = connection.execute(
        """
        SELECT id, name, encrypted_workspace_key IS NOT NULL AS encryption
        FROM projects
        WHERE account_id = %s
        ORDER BY name, id
        """,
        [account_id],
    )
    return [Project(**row) for row in rows]


def delete_project(connection: Connection[DictRow], account_id: UUID, project_id: UUID) -> bool:
    """
    Delete a project with its items and service keys and return True, or False if
    the account has no such project.
    """
    result = connection.execute(
        "DELETE FROM projects WHERE id = %s AND account_id = %s",
        [
            project_id,
            account_id,
        ],
    )
    return result.rowcount == 1


def open_project(connection: Connection[DictRow], service_key: str) -> OpenProject | None:
    project = connection.execute(
        """
        SELECT projects.id, projects.encrypted_workspace_key
        FROM projects
        JOIN service_keys ON service_keys.project_id = projects.id
        WHERE service_keys.key_hash = %s
        """,
        [hash_token(service_key)],
    ).fetchone()

    if project is None:
        return None

    return _open(project)


def open_owned_project(
    connection: Connection[DictRow],
    account_id: UUID,
    project_id: UUID,
) -> OpenProject | None:
    """
    Open a project for its owner, or return None if the account has no such
    project.
    """
    project = connection.execute(
        "SELECT id, encrypted_workspace_key FROM projects WHERE id = %s AND account_id = %s",
        [
            project_id,
            account_id,
        ],
    ).fetchone()

    if project is None:
        return None

    return _open(project)


def _open(project: DictRow) -> OpenProject:
    if project["encrypted_workspace_key"] is None:
        return OpenProject(project["id"], None)

    master_key = load_key("TELEMETRY_MASTER_KEY")
    context = get_workspace_key_context(project["id"])
    raw_bytes = master_key.decrypt(project["encrypted_workspace_key"], context)
    return OpenProject(project["id"], Key(raw_bytes))
