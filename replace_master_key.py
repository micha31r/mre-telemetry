import os, psycopg

from encryption_library.core import Key
from psycopg import Connection
from psycopg.rows import DictRow, dict_row

from telemetry.projects import get_workspace_key_context, load_key


def replace_master_key(connection: Connection[DictRow], old_key: Key, new_key: Key) -> int:
    """
    Encrypt every workspace key with the new master key and return how many there
    were. Run this in one transaction, or a failure can leave two keys in use.
    """
    projects = connection.execute(
        """
        SELECT id, encrypted_workspace_key
        FROM projects
        WHERE encrypted_workspace_key IS NOT NULL
        FOR UPDATE
        """
    ).fetchall()

    for project in projects:
        context = get_workspace_key_context(project["id"])
        raw_bytes = old_key.decrypt(project["encrypted_workspace_key"], context)
        new_encrypted_key = new_key.encrypt(raw_bytes, context)

        connection.execute(
            "UPDATE projects SET encrypted_workspace_key = %s WHERE id = %s",
            [
                new_encrypted_key,
                project["id"],
            ],
        )

    return len(projects)


def main() -> None:
    old_key = load_key("TELEMETRY_MASTER_KEY")
    new_key = load_key("NEW_TELEMETRY_MASTER_KEY")

    # Prepared statements are off for the same reason as in application.py.
    with psycopg.connect(
        os.environ["DATABASE_URL"],
        prepare_threshold=None,
        row_factory=dict_row,
    ) as connection:
        replaced_count = replace_master_key(connection, old_key, new_key)

    print(f"Encrypted {replaced_count} workspace keys with the new master key.")


if __name__ == "__main__":
    main()
