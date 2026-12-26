import hmac
from datetime import timedelta
from typing import Literal
from uuid import UUID, uuid4

from crawleruseragents import is_crawler
from fastapi import HTTPException
from psycopg import Connection
from psycopg.errors import InvalidParameterValue
from psycopg.rows import DictRow
from psycopg.types.json import Jsonb

from app.schemas import (
    FindItemsRequest,
    FoundItems,
    Group,
    Item,
    ItemFilters,
    NewItem,
    Period,
    Summary,
    SummaryRequest,
    TagName,
)
from app.services.projects import OpenProject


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

# The sum adds up the tag named by the "sum" parameter, skipping values that are not
# numbers.
COUNTS = """
    count(*) AS count,
    count(DISTINCT visitor_hash) AS visitors,
    coalesce(sum((tags ->> %(sum)s)::float8)
        FILTER (WHERE jsonb_typeof(tags -> %(sum)s) = 'number'), 0) AS sum
"""

MOST_GROUPS = 100


def add_items(connection: Connection[DictRow], project: OpenProject, items: list[NewItem]) -> int:
    """
    Add the items and return how many were stored. Items from bots, and those the
    project already has, are skipped.
    """
    rows = []

    for item in items:
        if item.user_agent is not None and _is_bot(item.user_agent):
            continue

        item_id = item.id or uuid4()
        details = item.details
        encrypted_details = None
        visitor_hash = None
        expires_at = None

        if project.workspace_key is not None and details is not None:
            context = _get_details_context(item_id)
            encrypted_details = project.workspace_key.encrypt(details.encode(), context)
            details = None

        if item.visitor is not None:
            visitor_hash = _hash_visitor(project, item.visitor)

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
            visitor_hash,
            expires_at,
        ]
        rows.append(row)

    # Two requests with the same IDs would wait for each other in different orders.
    rows.sort(key=lambda row: row[0])

    with connection.cursor() as cursor:
        cursor.executemany(
            """
            INSERT INTO items (
                id, project_id, name, timestamp, tags, details, encrypted_details,
                visitor_hash, expires_at
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
            ON CONFLICT (project_id, id) DO NOTHING
            """,
            rows,
        )
        return cursor.rowcount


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


def summarise_items(
    connection: Connection[DictRow],
    project_id: UUID,
    request: SummaryRequest,
) -> Summary:
    """
    Count the matching items and their visitors, and add up the numbers of one tag,
    for each day and month in the time zone and for each group. Also list the tags
    that the items have.
    """
    parameters = _create_filter_parameters(project_id, request)
    parameters["group_by"] = request.group_by
    parameters["sum"] = request.sum
    parameters["time_zone"] = request.time_zone
    parameters["most_groups"] = MOST_GROUPS

    total = connection.execute(
        f"""
        SELECT count(DISTINCT visitor_hash) AS visitors
        FROM items
        WHERE {MATCHES_FILTERS} AND {IS_NOT_EXPIRED}
        """,
        parameters,
    ).fetchone()
    assert total is not None

    groups = connection.execute(
        f"""
        SELECT
            CASE WHEN %(group_by)s::text IS NULL THEN name ELSE tags ->> %(group_by)s END AS value,
            {COUNTS}
        FROM items
        WHERE {MATCHES_FILTERS} AND {IS_NOT_EXPIRED}
        GROUP BY value
        ORDER BY {request.order_by} DESC, value
        LIMIT %(most_groups)s
        """,
        parameters,
    )
    tags = connection.execute(
        f"""
        SELECT tag.key AS name, bool_or(jsonb_typeof(tag.value) = 'number') AS has_numbers
        FROM items, jsonb_each(tags) AS tag
        WHERE {MATCHES_FILTERS} AND {IS_NOT_EXPIRED}
        GROUP BY tag.key
        ORDER BY tag.key
        """,
        parameters,
    )
    return Summary(
        visitors=total["visitors"],
        days=_count_by_period(connection, parameters, "day"),
        months=_count_by_period(connection, parameters, "month"),
        groups=[Group(**row) for row in groups],
        tags=[TagName(**row) for row in tags],
    )


def _count_by_period(
    connection: Connection[DictRow],
    parameters: dict[str, object],
    period: Literal["day", "month"],
) -> list[Period]:
    try:
        rows = connection.execute(
            f"""
            SELECT
                date_trunc('{period}', timestamp AT TIME ZONE %(time_zone)s::text)::date AS start,
                {COUNTS}
            FROM items
            WHERE {MATCHES_FILTERS} AND {IS_NOT_EXPIRED}
            GROUP BY start
            ORDER BY start
            """,
            parameters,
        )
    except InvalidParameterValue:
        raise HTTPException(422, "Send a time zone such as Australia/Melbourne.")

    return [Period(**row) for row in rows]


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


def _is_bot(user_agent: str) -> bool:
    # The list also has Facebook's in-app browser on Android, which people use.
    return "MetaIAB" not in user_agent and is_crawler(user_agent)


def _hash_visitor(project: OpenProject, visitor: str) -> bytes:
    # The same visitor gets another hash in every project. Only an encrypted project
    # has a secret, which keeps others from trying out every IP address.
    secret = project.id.bytes if project.workspace_key is None else project.workspace_key.raw_bytes
    return hmac.digest(secret, f"visitor:{visitor}".encode(), "sha256")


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
