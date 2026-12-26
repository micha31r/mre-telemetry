# Architecture

This service collects page views, clicks, logs and measurements from any app.
Everything is done through its API.

It is a FastAPI service that runs on Vercel and stores everything in Postgres.

Accounts and logging in come from the
[auth library](https://github.com/micha31r/mre-core/blob/main/auth/docs/architecture.md).
The accounts are stored in this service's own database.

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
belongs to one project. It adds items to it, and can also delete them if the
developer allowed that when generating it.

## Keys

| Key           | Who holds it     | What it opens                      |
| ------------- | ---------------- | ---------------------------------- |
| Session token | The developer    | Their projects, keys and items     |
| Service key   | The app's server | Adding to one project, or deleting |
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

## Views and visitors

A view is one item. A visitor is counted once, however many items they caused.

```text
 Items from an app
    |
    | leave out the user agents of known bots
    | leave out the IDs that the project already has
    v
 Views           every item that is left
    |
    | count each visitor once
    v
 Visitors
```

The app says who the `visitor` is. Telemetry stores a hash of it that differs in
every project, and never stores the `user_agent`. An encrypted project makes the
hash with its workspace key. Without encryption, someone with a leaked database
can try out IP addresses until one matches.

Known bots come from the
[crawler-user-agents](https://github.com/monperrus/crawler-user-agents) list. A
bot that claims to be an ordinary browser is counted as a visitor.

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

The
[encryption library](https://github.com/micha31r/mre-core/blob/main/encryption/docs/architecture.md)
does this work. Each encrypted value is tied to its project or item, so swapping
values between rows is detected.

Replacing the master key encrypts the workspace keys again. The items stay as
they are. See [usage](usage.md#replacing-the-master-key) for the steps.

## Deleting old items

An item with a `lifespan` is hidden as soon as it expires. A daily job then
deletes it from the database. Vercel starts the job with a `GET` request, the
only kind its scheduler sends.

## If something leaks

| What leaks              | What is affected                                   |
| ----------------------- | -------------------------------------------------- |
| Service key             | False items in one project, until it is deleted    |
| One that can delete     | The items of that project can be deleted too       |
| Password                | Everything in that account                         |
| Session token           | The same, until the session ends                   |
| Master key              | Nothing by itself                                  |
| Database                | Everything but the encrypted details and visitors  |
| Database and master key | Everything                                         |
| Running server          | Everything                                         |
