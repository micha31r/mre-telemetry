# Architecture

This service collects page views, clicks, logs and measurements from any app.
Everything is done through its API.

## Main parts

It is a FastAPI service that runs on Vercel and stores everything in Postgres.

| Part                        | What it does                                 |
| --------------------------- | -------------------------------------------- |
| `app/main.py`               | Starts the API and reports bad input         |
| `app/routes/`               | Receives requests, one file per group        |
| `app/services/`             | Does the work behind each request            |
| `app/authentication.py`     | Checks service keys and the cron secret      |
| `app/schemas.py`            | Checks what requests send and return         |
| `app/replace_master_key.py` | Replaces the master key, run by hand         |
| `database/schema.sql`       | Creates the service's own tables             |
| `shared_library`            | Handles accounts and the database connection |

The [shared library](../../shared/docs/architecture.md) is the same in every
service, while each service has its own accounts and database.

See [usage](usage.md) for set up and examples, and [contracts](contracts.md) for
every request.

## How data is organized

```text
 Account                     one per developer
    |
    v
 Project                     one per app
    |
    +---> Service keys       used by the app's server
    |
    +---> Items              page views, clicks, logs, measurements
```

Deleting a project also deletes its service keys and items. A service key
belongs to one project, so it can only reach the items of that project.

## Keys

| Key           | Who holds it     | What it opens                      |
| ------------- | ---------------- | ---------------------------------- |
| Session token | The developer    | Their projects and service keys    |
| Service key   | The app's server | The items of one project           |
| Cron secret   | Vercel           | The daily job                      |
| Master key    | This service     | The workspace key of every project |

The database stores session tokens and service keys as SHA-256 hashes, and
passwords as Argon2id hashes. A session ends after 30 days, or when the
developer logs out.

## Adding an item

```text
 App's server
    |
    | items and service key
    v
 Telemetry       finds the project of the key
    |
    | encrypts details, if the project uses encryption
    v
 Postgres
```

The app's server sends the items, which keeps the service key away from the
people who use the app.

## Encryption

A project encrypts `details` unless this is turned off when it is created. The
name, timestamp and tags of an item stay readable, because items are found by
them. Private data belongs in `details`.

```text
 Master key              kept outside the database
    |
    v
 Workspace key           one per project
    |
    v
 Details of an item
```

The [encryption library](../../encryption/docs/architecture.md) does this work.
Each encrypted value is tied to its project or item, so swapping values between
rows is detected.

Replacing the master key encrypts the workspace keys again. The items stay as
they are. See [usage](usage.md#replacing-the-master-key) for the steps.

## Deleting old items

An item with a `lifespan` is hidden as soon as it expires. A daily job then
deletes it from the database. Vercel starts the job with a `GET` request, the
only kind its scheduler sends.

## If something leaks

| What leaks              | What is affected                                   |
| ----------------------- | -------------------------------------------------- |
| Service key             | The items of one project, until the key is deleted |
| Password                | Everything in that account                         |
| Session token           | The same, until the session ends                   |
| Master key              | Nothing by itself                                  |
| Database                | Everything except encrypted `details`              |
| Database and master key | Everything                                         |
| Running server          | Everything                                         |

Someone with an account's password or session token can generate a service key,
so they can also read its items.
