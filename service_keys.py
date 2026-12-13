from uuid import UUID, uuid4

from psycopg import Connection
from psycopg.rows import DictRow

from telemetry.accounts import create_token, hash_token
from telemetry.api_schemas import GeneratedServiceKey, ServiceKey


def generate_service_key(
    connection: Connection[DictRow],
    account_id: UUID,
    project_id: UUID,
    name: str,
) -> GeneratedServiceKey | None:
    """
    Create a service key for a project and return it, or None if the account has
    no such project. Only its hash is stored, so it cannot be shown again.
    """
    key_id = uuid4()
    service_key = create_token()

    result = connection.execute(
        """
        INSERT INTO service_keys (id, project_id, name, key_hash)
        SELECT %s, id, %s, %s
        FROM projects
        WHERE id = %s AND account_id = %s
        """,
        [
            key_id,
            name,
            hash_token(service_key),
            project_id,
            account_id,
        ],
    )

    if result.rowcount == 0:
        return None

    return GeneratedServiceKey(
        id=key_id,
        project_id=project_id,
        name=name,
        service_key=service_key,
    )


def list_service_keys(connection: Connection[DictRow], account_id: UUID) -> list[ServiceKey]:
    rows = connection.execute(
        """
        SELECT service_keys.id, service_keys.project_id, service_keys.name
        FROM service_keys
        JOIN projects ON projects.id = service_keys.project_id
        WHERE projects.account_id = %s
        ORDER BY service_keys.name, service_keys.id
        """,
        [account_id],
    )
    return [ServiceKey(**row) for row in rows]


def delete_service_key(connection: Connection[DictRow], account_id: UUID, key_id: UUID) -> bool:
    """
    Delete a service key and return True, or False if the account has no such key.
    The key stops working at once.
    """
    result = connection.execute(
        """
        DELETE FROM service_keys
        USING projects
        WHERE service_keys.id = %s
            AND projects.id = service_keys.project_id
            AND projects.account_id = %s
        """,
        [
            key_id,
            account_id,
        ],
    )
    return result.rowcount == 1
