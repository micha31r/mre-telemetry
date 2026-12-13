# Usage

## Set up

Run these from the `telemetry` folder:

```bash
pip install ../encryption -e . --group development
psql "$DATABASE_URL" -f database_schema.sql
```

Then set these environment variables:

| Environment variable   | Value                                       |
| ---------------------- | ------------------------------------------- |
| `DATABASE_URL`         | The Postgres URL, the pooled one on Vercel  |
| `TELEMETRY_MASTER_KEY` | A new key, from the command below           |
| `CRON_SECRET`          | A long random text, sent by the daily job   |

Create the master key once, and back it up outside the database. Losing it makes
the `details` of every encrypted project unreadable.

```bash
python -c "
import base64
from encryption_library.core import create_key
print(base64.b64encode(create_key().raw_bytes).decode())
"
```

Start the service:

```bash
uvicorn telemetry.application:app
```

## Deploy to Vercel

Create a Vercel project from this repo, set its root directory to `telemetry`
and add the environment variables. Keep the setting that includes files outside
the root directory on, because the build installs the library from `encryption`.

`vercel.json` deletes expired items once a day.

## Example

Sign up, log in, create a project and generate a service key for it:

```bash
curl localhost:8000/v1/signup --json \
  '{"email": "jason@example.com", "password": "a long password"}'

curl localhost:8000/v1/login --json \
  '{"email": "jason@example.com", "password": "a long password"}'

curl localhost:8000/v1/projects --json '{"name": "Notes"}' \
  -H "Authorization: Bearer $SESSION_TOKEN"

curl localhost:8000/v1/keys/generate \
  -H "Authorization: Bearer $SESSION_TOKEN" \
  --json '{"project_id": "'"$PROJECT_ID"'", "name": "Website"}'
```

The service key is shown only once. Use it to add and find items:

```bash
curl localhost:8000/v1/items \
  -H "Authorization: Bearer $SERVICE_KEY" \
  --json '{"items": [{"name": "page.viewed", "tags": {"user": "42"}}]}'

curl "localhost:8000/v1/items?tag=user:42" \
  -H "Authorization: Bearer $SERVICE_KEY"
```

The running service lists every request at `/docs`.

## Replacing a service key

1. Generate a new key for the project.
2. Switch the app to the new key.
3. Delete the old key with `DELETE /v1/keys/<id>`. `GET /v1/keys` lists the IDs.

## Adding and finding items

| Rule                                   | Detail                         |
| -------------------------------------- | ------------------------------ |
| `timestamp` includes a time zone       | Such as `2026-12-01T10:00:00Z` |
| `lifespan` is in whole days            | Counted from the `timestamp`   |
| One request adds up to 1000 items      | All of them are saved, or none |
| One page holds up to 1000 items        | 100 if `limit` is left out     |
| `since` is included, `until` is not    | Ranges can follow each other   |
| An item has to match every filter      | Including each repeated `tag`  |
| `tag=user:42` finds text and numbers   | Values are compared as text    |
| A tag filter splits at its first colon | Keep colons out of tag names   |

## Replacing the master key

Replace the master key if it leaks. Requests for encrypted projects fail between
the last two steps, and a project created then stays unreadable, so pause
anything that creates projects first.

1. Create a new key with the command above.
2. Set `NEW_TELEMETRY_MASTER_KEY` to the new key, and keep the old one in
   `TELEMETRY_MASTER_KEY`.
3. Run `python -m telemetry.replace_master_key`.
4. Set `TELEMETRY_MASTER_KEY` to the new key on Vercel and deploy again.

If the script fails, every project keeps the old key.

## Running the tests

Run these from the `telemetry` folder, with any Postgres database:

```bash
pip install ../encryption -e . --group development
TEST_DATABASE_URL="postgresql://localhost/postgres" pytest
```

The tests create a schema named `telemetry_test`, and delete it afterwards.
