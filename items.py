from datetime import timedelta
from uuid import UUID, uuid4

from psycopg import Connection
from psycopg.rows import DictRow
from psycopg.types.json import Jsonb

from telemetry.api_schemas import FindItemsRequest, FoundItems, Item, ItemFilters
from telemetry.projects import OpenProject


# Use this condition with the parameters from _create_filter_parameters. A filter
# that is left out is null and matches every item.
MATCHES_FILTERS = """
    project_id = %(project_id)s
    AND (%(name)s::text IS NULL OR name = %(name)s)
    AND (%(since)s::timestamptz IS NULL OR timestamp >= %(since)s)
    AND (%(until)s::timestamptz IS NULL OR timestamp < %(until)s)
    AND NOT EXISTS (
        SELECT
        FROM unnest(%(tag_names)s::text[], %(tag_values)s::text[]) AS wanted (name, value)
        WHERE items.tags ->> wanted.name IS DISTINCT FROM wanted.value
    )
"""

IS_NOT_EXPIRED = "(expires_at IS NULL OR expires_at > now())"


def add_items(connection: Connection[DictRow], project: OpenProject, items: list[Item]) -> None:
    rows = []

    for item in items:
        item_id = uuid4()
        details = item.details
        encrypted_details = None
        expires_at = None

        if project.workspace_key is not None and details is not None:
            context = _get_details_context(item_id)
            encrypted_details = project.workspace_key.encrypt(details.encode(), context)
            details = None

        if item.lifespan is not None:
            expires_at = item.timestamp + timedelta(days=item.lifespan)

        row = [
            item_id,
            project.id,
            item.name,
            item.timestamp,
            Jsonb(item.tags),
            details,
            encrypted_details,
            expires_at,
        ]
        rows.append(row)

    with connection.cursor() as cursor:
        cursor.executemany(
            """
            INSERT INTO items (
                id, project_id, name, timestamp, tags, details, encrypted_details, expires_at
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
            """,
            rows,
        )


def find_items(
    connection: Connection[DictRow],
    project: OpenProject,
    request: FindItemsRequest,
) -> FoundItems:
    parameters = _create_filter_parameters(project.id, request)
    parameters["limit"] = request.limit
    parameters["offset"] = (request.page - 1) * request.limit

    count = connection.execute(
        f"SELECT count(*) AS total FROM items WHERE {MATCHES_FILTERS} AND {IS_NOT_EXPIRED}",
        parameters,
    ).fetchone()
    assert count is not None

    rows = connection.execute(
        f"""
        SELECT
            id,
            name,
            timestamp,
            tags,
            details,
            encrypted_details,
            extract(day FROM expires_at - timestamp)::integer AS lifespan
        FROM items
        WHERE {MATCHES_FILTERS} AND {IS_NOT_EXPIRED}
        ORDER BY timestamp DESC, id DESC
        LIMIT %(limit)s OFFSET %(offset)s
        """,
        parameters,
    )
    items = [_read_item(project, row) for row in rows]
    return FoundItems(items=items, total=count["total"])


def delete_items(
    connection: Connection[DictRow],
    project: OpenProject,
    filters: ItemFilters,
) -> int:
    parameters = _create_filter_parameters(project.id, filters)
    result = connection.execute(f"DELETE FROM items WHERE {MATCHES_FILTERS}", parameters)
    return result.rowcount


def delete_expired_items(connection: Connection[DictRow]) -> int:
    result = connection.execute("DELETE FROM items WHERE expires_at <= now()")
    return result.rowcount


def _get_details_context(item_id: UUID) -> str:
    return f"item:{item_id}"


def _create_filter_parameters(project_id: UUID, filters: ItemFilters) -> dict[str, object]:
    tag_names = []
    tag_values = []

    for tag_filter in filters.tag:
        parts = tag_filter.split(":", maxsplit=1)
        tag_names.append(parts[0])
        tag_values.append(parts[1])

    return {
        "project_id": project_id,
        "name": filters.name,
        "since": filters.since,
        "until": filters.until,
        "tag_names": tag_names,
        "tag_values": tag_values,
    }


def _read_item(project: OpenProject, row: DictRow) -> Item:
    details = row["details"]

    if project.workspace_key is not None and row["encrypted_details"] is not None:
        context = _get_details_context(row["id"])
        details = project.workspace_key.decrypt(row["encrypted_details"], context).decode()

    return Item(
        name=row["name"],
        timestamp=row["timestamp"],
        tags=row["tags"],
        details=details,
        lifespan=row["lifespan"],
    )
