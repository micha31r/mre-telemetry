# Usage

## Deploying your own copy

You need a [Vercel](https://vercel.com) account, an email provider with SMTP
such as [Resend](https://resend.com), and [uv](https://docs.astral.sh/uv/) and
`psql` on your computer. Fork this repo, clone your fork, and run the commands
from its folder.

### 1. Create the database

Create a Postgres database, such as one on [Neon](https://neon.com), and keep
its URL for the next step:

```bash
export DATABASE_URL="postgresql://..."
```

### 2. Create the tables

The first command creates the tables for accounts, the second one telemetry's
own:

```bash
uv run python -m mre_auth.print_tables | psql "$DATABASE_URL"
cat database/*.sql | psql "$DATABASE_URL"
```

### 3. Create the master key

Back it up outside the database. Losing it makes the `details` of every
encrypted project unreadable.

```bash
uv run python -c "
import base64
from mre_encryption.core import create_key
print(base64.b64encode(create_key().raw_bytes).decode())
"
```

### 4. Deploy the service

Create a Vercel project from your fork, with these environment variables:

| Environment variable   | Value                                            |
| ---------------------- | ------------------------------------------------ |
| `DATABASE_URL`         | The Postgres URL, the pooled one on Vercel       |
| `TELEMETRY_MASTER_KEY` | The key from step 3                              |
| `CRON_SECRET`          | A long random text, sent by the daily job        |
| `APP_NAME`             | The name in emails, such as `Telemetry`          |
| `EMAIL_FROM`           | The sender, such as `Telemetry <hi@example.com>` |
| `SMTP_HOST`            | The email provider's SMTP server                 |
| `SMTP_PORT`            | Its port, usually `587`                          |
| `SMTP_USERNAME`        | The login for the SMTP server                    |
| `SMTP_PASSWORD`        | The password or API key for the SMTP server      |

The other settings, and how to try the emails before you have a domain, are in
the docs of the
[auth library](https://github.com/micha31r/mre-core/blob/main/auth/docs/usage.md#settings).

`vercel.json` deletes expired items once a day.

### 5. Deploy the website

Create a second Vercel project from your fork, with these settings:

| Setting                            | Value             |
| ---------------------------------- | ----------------- |
| Root directory                     | `web`             |
| Framework                          | Vite              |
| `BACKEND_URL` environment variable | The service's URL |

`BACKEND_URL` is an address such as `https://telemetry-api.example.com`.
`web/vercel.json` forwards `/v1` to it and sends every other path to
`index.html`.

A passkey belongs to one website. To log in with one, add the website's address
to the service's environment variables and deploy the service again:

| Environment variable | Value                                            |
| -------------------- | ------------------------------------------------ |
| `PASSKEY_RP_ID`      | The domain, such as `telemetry.example.com`      |
| `PASSKEY_ORIGIN`     | The URL, such as `https://telemetry.example.com` |

### 6. Sign up

Open the website, sign up, and confirm your email with the code sent to it.

### 7. Close sign-up

Only you use telemetry, so set `SIGN_UP` to `closed` in the service's
environment variables and deploy it again. Nobody else can then sign up and
store data in it.

## Running it locally

Create the tables and the master key as in steps 1 to 3, set the environment
variables of step 4 in your terminal, and start the service:

```bash
uv sync --group development
uv run uvicorn app.main:app
```

Then start the [website](../web/README.md).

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

1. Create a new key with the command from [step 3](#3-create-the-master-key).
2. Set `NEW_TELEMETRY_MASTER_KEY` to the new key, and keep the old one in
   `TELEMETRY_MASTER_KEY`.
3. Run `uv run python -m app.replace_master_key`.
4. Set `TELEMETRY_MASTER_KEY` to the new key on Vercel and deploy again.

If the script fails, every project keeps the old key.

## Changing the tables

The files in `database/` run in the order of their numbers, and each one runs
once in every database. To change the tables:

1. Add a file with the next number, such as `004_nicknames.sql`.
2. Run it in the database of each deployed copy.
3. Deploy the service.

```bash
psql "$DATABASE_URL" -f database/004_nicknames.sql
```

## Updating mre-core

Accounts, encryption and the screens around the website come from a tag of
[mre-core](https://github.com/micha31r/mre-core). To use a newer tag:

1. Change the tag in `pyproject.toml` and `web/package.json`.
2. Run `uv lock` in this repo's folder, and `npm install` in `web`.
3. Run each new file of its
   [`auth/database`](https://github.com/micha31r/mre-core/tree/main/auth/database)
   folder in the database of each deployed copy.
4. Deploy the service and the website.

## Running the tests

Run these with any Postgres database:

```bash
uv sync --group development
TEST_DATABASE_URL="postgresql://localhost/postgres" uv run pytest
```

The tests create a schema named `telemetry_test`, and delete it afterwards.
