# Usage

## Set up

Run these from the `telemetry` folder, with [uv](https://docs.astral.sh/uv/)
installed:

```bash
uv sync --group development
cat ../auth/database/*.sql database/*.sql | psql "$DATABASE_URL"
```

The second command creates the auth library's tables, then the service's own.
See [changing the tables](../../README.md#changing-the-tables) for a database
that already has some of them.

Then set these environment variables:

| Environment variable   | Value                                      |
| ---------------------- | ------------------------------------------ |
| `DATABASE_URL`         | The Postgres URL, the pooled one on Vercel |
| `TELEMETRY_MASTER_KEY` | A new key, from the command below          |
| `CRON_SECRET`          | A long random text, sent by the daily job  |

Signing up sends a confirmation email, so the service also needs the email
settings that the [auth library](../../auth/docs/usage.md#settings) lists, along
with any it needs for passkeys and the authenticator app.

Only you use telemetry, so once you have signed up and confirmed your email, set
`SIGN_UP` to `closed`. Nobody else can then sign up and store data in it.

Create the master key once, and back it up outside the database. Losing it makes
the `details` of every encrypted project unreadable.

```bash
uv run python -c "
import base64
from mre_encryption.core import create_key
print(base64.b64encode(create_key().raw_bytes).decode())
"
```

Start the service:

```bash
uv run uvicorn app.main:app
```

## Deploy to Vercel

Create a Vercel project from this repo, set its root directory to `telemetry`
and add the environment variables. Keep the setting that includes files outside
the root directory on, because the build installs the libraries from
`encryption` and `auth`.

`vercel.json` deletes expired items once a day.

## Example

Sign up, confirm the email, log in, create a project and generate a service key
for it:

```bash
curl localhost:8000/v1/signup --json \
  '{"email": "jason@example.com", "password": "a long password"}'

curl localhost:8000/v1/email/confirm \
  --json '{"email": "jason@example.com", "code": "<code from the email>"}'

curl localhost:8000/v1/login --json \
  '{"email": "jason@example.com", "password": "a long password"}'

curl localhost:8000/v1/projects --json '{"name": "Notes"}' \
  -H "Authorization: Bearer $SESSION_TOKEN"

curl localhost:8000/v1/keys/generate \
  -H "Authorization: Bearer $SESSION_TOKEN" \
  --json '{"project_id": "'"$PROJECT_ID"'", "name": "Website"}'
```

The service key is shown only once. Apps use it to add items:

```bash
curl localhost:8000/v1/items \
  -H "Authorization: Bearer $SERVICE_KEY" \
  --json '{"items": [{"name": "page.viewed", "tags": {"user": "42"}}]}'
```

An item is kept forever, unless it has a `lifespan` in days:

```json
{"name": "page.viewed", "tags": {"user": "42"}, "lifespan": 90}
```

To count visitors, send the `user_agent` that your server received, and a
`visitor`. Use the account's ID, or the IP address and browser of someone who is
not logged in:

```json
{
  "name": "page.viewed",
  "tags": {"path": "/pricing"},
  "visitor": "203.0.113.7 Mozilla/5.0 (iPhone; ...) Safari/604.1",
  "user_agent": "Mozilla/5.0 (iPhone; ...) Safari/604.1"
}
```

Send the `user_agent` only for visits from a browser. The HTTP libraries that
apps and scripts use, such as okhttp, count as bots.

Give an item an `id`, a random UUID, if your app sends it again after a failure.
It is then stored once.

Read them with your login, on the [website](../web/README.md) or through the
API. The second request adds up the seconds for each user:

```bash
curl "localhost:8000/v1/projects/$PROJECT_ID/items?tag=user:42" \
  -H "Authorization: Bearer $SESSION_TOKEN"

curl -G "localhost:8000/v1/projects/$PROJECT_ID/summary" \
  -H "Authorization: Bearer $SESSION_TOKEN" \
  -d group_by=user -d sum=seconds
```

An app that has to delete items itself, such as when someone closes their
account, needs a key generated with `"can_delete": true`:

```bash
curl -X DELETE "localhost:8000/v1/items?tag=user:42" \
  -H "Authorization: Bearer $SERVICE_KEY"
```

Keep the other keys without it. A leaked key that can delete could empty its
project.

See [contracts](contracts.md) for every request, field and limit. The running
service also lists them at `/docs`.

## Replacing a service key

1. Generate a new key for the project, with the same `can_delete`.
2. Switch the app to the new key.
3. Delete the old key with `DELETE /v1/keys/<id>`. `GET /v1/keys` lists the IDs.

## Finding items page by page

Items are newest first. When reading several pages, keep the same `until` on
every request, so new items do not shift the pages:

```bash
curl -G "localhost:8000/v1/projects/$PROJECT_ID/items" \
  -H "Authorization: Bearer $SESSION_TOKEN" \
  -d tag=user:42 -d until=2026-12-13T00:00:00Z -d page=2
```

## Replacing the master key

Replace the master key if it leaks. Requests for encrypted projects fail between
the last two steps, and a project created then stays unreadable, so pause
anything that creates projects first.

1. Create a new key with the command above.
2. Set `NEW_TELEMETRY_MASTER_KEY` to the new key, and keep the old one in
   `TELEMETRY_MASTER_KEY`.
3. Run `uv run python -m app.replace_master_key`.
4. Set `TELEMETRY_MASTER_KEY` to the new key on Vercel and deploy again.

If the script fails, every project keeps the old key.

## Running the tests

Run these from the `telemetry` folder, with any Postgres database:

```bash
uv sync --group development
TEST_DATABASE_URL="postgresql://localhost/postgres" uv run pytest
```

The tests create a schema named `telemetry_test`, and delete it afterwards.
