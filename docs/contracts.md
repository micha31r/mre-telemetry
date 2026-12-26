# Contracts

## Requests

Signing up, logging in and every other account request come from the auth
library, which lists them in
[its contracts](https://github.com/micha31r/mre-core/blob/main/auth/docs/contracts.md).

Send the key as `Authorization: Bearer <key>`. It is a session token, a service
key or the cron secret. A browser can send the `__Host-session` cookie that
logging in sets, instead of the session token.

Apps add items with a service key. It can also delete them if `can_delete` was
set when it was generated, and it can never read them. The owner of a project
reads and deletes items with their login, such as from the website.

| Request                          | Key     | What it does                   |
| -------------------------------- | ------- | ------------------------------ |
| `POST /v1/projects`              | Session | Creates a project              |
| `GET /v1/projects`               | Session | Lists your projects            |
| `DELETE /v1/projects/<id>`       | Session | Deletes a project and its data |
| `POST /v1/keys/generate`         | Session | Generates a service key        |
| `GET /v1/keys`                   | Session | Lists your service keys        |
| `DELETE /v1/keys/<id>`           | Session | Deletes a service key          |
| `POST /v1/items`                 | Service | Adds items                     |
| `DELETE /v1/items`               | Service | Deletes matching items         |
| `POST /v1/projects/<id>/items`   | Session | Adds items to your project     |
| `GET /v1/projects/<id>/items`    | Session | Finds your project's items     |
| `DELETE /v1/projects/<id>/items` | Session | Deletes your matching items    |
| `GET /v1/projects/<id>/summary`  | Session | Counts and adds up your items  |
| `GET /v1/delete_expired_items`   | Cron    | Deletes expired items          |

## What they send and return

Bodies are JSON. `GET` and `DELETE` requests send filters in the URL.

| Request                          | Sends                | Returns          |
| -------------------------------- | -------------------- | ---------------- |
| `POST /v1/projects`              | `name`, `encryption` | The project      |
| `GET /v1/projects`               | Nothing              | `projects`       |
| `DELETE /v1/projects/<id>`       | Nothing              | Nothing          |
| `POST /v1/keys/generate`         | The key's fields     | The service key  |
| `GET /v1/keys`                   | Nothing              | `keys`           |
| `DELETE /v1/keys/<id>`           | Nothing              | Nothing          |
| `POST /v1/items`                 | `items`              | `stored`         |
| `DELETE /v1/items`               | At least one filter  | `deleted`        |
| `POST /v1/projects/<id>/items`   | `items`              | `stored`         |
| `GET /v1/projects/<id>/items`    | Filters, page        | `items`, `total` |
| `DELETE /v1/projects/<id>/items` | At least one filter  | `deleted`        |
| `GET /v1/projects/<id>/summary`  | Filters, tags        | The summary      |
| `GET /v1/delete_expired_items`   | Nothing              | `deleted`        |

A successful request returns `200`, or `201` if it created something, or `204`
if it returns nothing. `stored` and `deleted` are numbers of items. `total`
counts every match, not only the items on the page.

## Project

| Field        | Type          | Rule                             |
| ------------ | ------------- | -------------------------------- |
| `id`         | UUID          | Set by the service               |
| `name`       | text          | Required                         |
| `encryption` | true or false | True if left out, and then fixed |

## Service key

| Field         | Type          | Rule                                |
| ------------- | ------------- | ----------------------------------- |
| `id`          | UUID          | Set by the service                  |
| `project_id`  | UUID          | Required, one of your projects      |
| `name`        | text          | Required                            |
| `can_delete`  | true or false | False if left out, and then fixed   |
| `service_key` | text          | Returned once, when it is generated |

## Item

| Field        | Type            | Rule                                     |
| ------------ | --------------- | ---------------------------------------- |
| `name`       | text            | Required                                 |
| `timestamp`  | date and time   | With a time zone, or now if left out     |
| `tags`       | text or numbers | By name, such as `{"user": "42"}`        |
| `details`    | text            | Encrypted if the project uses encryption |
| `lifespan`   | whole days      | 1 to 36,500, or kept forever if left out |
| `id`         | UUID            | Only for adding, random if left out      |
| `visitor`    | text            | Only for adding, who the item came from  |
| `user_agent` | text            | Only for adding, the visitor's browser   |

A lifespan is counted from the timestamp, which is between the years 1900 and
3000. One request adds up to 1,000 items. If one of them breaks a rule, none is
saved.

An item is skipped if its `user_agent` belongs to a known bot, or if the project
already has an item with its `id`. `stored` counts the others.

## Filters

An item has to match every filter that is sent.

| Filter  | What it matches                                         |
| ------- | ------------------------------------------------------- |
| `name`  | Items with exactly this name                            |
| `tag`   | A tag and its value, such as `user:42`, can be repeated |
| `since` | Items from this time on                                 |
| `until` | Items before this time                                  |

A tag filter splits at its first colon and compares values as text, so
`user:42` finds both `"42"` and `42`.

## Pages

| Field   | Rule                                        |
| ------- | ------------------------------------------- |
| `page`  | Starts at 1, which is also the default      |
| `limit` | 1 to 1,000 items on a page, 100 if left out |

Items are newest first.

## Summary

A summary covers every item that matches the filters. Four more fields choose
what it shows:

| Field       | Rule                                                  |
| ----------- | ----------------------------------------------------- |
| `group_by`  | A tag, or the items are grouped by name               |
| `sum`       | A tag whose numbers are added up, or sums are zero    |
| `order_by`  | `count`, the default, `visitors` or `sum`             |
| `time_zone` | One such as `Australia/Melbourne`, or UTC if left out |

| Returns    | What it holds                                          |
| ---------- | ------------------------------------------------------ |
| `visitors` | How many different visitors there are                  |
| `days`     | The counts and `start` of each day with items          |
| `months`   | The same for each month                                |
| `groups`   | The counts of the first 100 groups, with their `value` |
| `tags`     | Each tag's `name`, and whether it `has_numbers`        |

Days and months start at midnight in the time zone.

The counts are `count` for the items, `visitors` and `sum`. A `value` is null
for the items without the tag.

## Errors

| Status | When it is returned                             |
| ------ | ----------------------------------------------- |
| `401`  | The key is wrong, or a session ended            |
| `403`  | The service key can only add items              |
| `404`  | You have no project or service key with this ID |
| `409`  | The email already has an account                |
| `422`  | Something that was sent breaks a rule above     |

Each of these has a `detail` that says what is wrong.

## Commands

| Command                                   | What it does            |
| ----------------------------------------- | ----------------------- |
| `uv run python -m app.replace_master_key` | Replaces the master key |
