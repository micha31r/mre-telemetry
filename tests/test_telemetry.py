import pytest

from app.replace_master_key import main as replace_master_key


PRIVATE_TEXT = "Card declined for someone@example.com"

PAYMENT_FAILED = {
    "name": "payment.failed",
    "timestamp": "2026-12-01T10:00:00Z",
    "tags": {
        "level": "error",
        "seconds": 1.5,
    },
    "details": PRIVATE_TEXT,
    "lifespan": 36500,
}


def create_page_view(user, day):
    return {
        "name": "page.viewed",
        "timestamp": f"2026-12-0{day}T00:00:00Z",
        "tags": {"user": user},
    }


@pytest.mark.parametrize(
    "encryption",
    [
        True,
        False,
    ],
)
def test_items_can_be_added_and_found(client, database, encryption):
    session_token = client.log_in_as_new_account("jason@example.com")
    project_id, service_key = client.create_project_with_key(session_token, encryption)
    client.add_items(service_key, [PAYMENT_FAILED])

    found = client.find_items(session_token, project_id)
    assert found["items"] == [PAYMENT_FAILED]
    assert found["total"] == 1

    stored_row = database.execute("SELECT items::text FROM items").fetchone()[0]
    stored_details = database.execute("SELECT encrypted_details FROM items").fetchone()[0]
    assert (PRIVATE_TEXT in stored_row) is not encryption
    assert (stored_details is not None) is encryption

    # Logging out ends the session, while the service key keeps working.
    client.send("POST", "/v1/logout", session_token)
    assert client.send("GET", "/v1/projects", session_token).status_code == 401
    client.add_items(service_key, [PAYMENT_FAILED])


def test_an_account_reaches_only_its_own_data(client):
    alice_token = client.log_in_as_new_account("alice@example.com")
    bob_token = client.log_in_as_new_account("bob@example.com")
    alice_project_id, alice_key = client.create_project_with_key(alice_token)
    bob_project_id, _ = client.create_project_with_key(bob_token)
    client.add_items(alice_key, [PAYMENT_FAILED])

    project_path = f"/v1/projects/{alice_project_id}"
    assert client.send("DELETE", project_path, bob_token).status_code == 404
    assert len(client.send("GET", "/v1/projects", bob_token).json()["projects"]) == 1

    alice_key_id = client.send("GET", "/v1/keys", alice_token).json()["keys"][0]["id"]
    key_request = {
        "project_id": alice_project_id,
        "name": "Website",
    }
    response = client.send("POST", "/v1/keys/generate", bob_token, json=key_request)
    assert response.status_code == 404
    assert client.send("DELETE", f"/v1/keys/{alice_key_id}", bob_token).status_code == 404
    assert len(client.send("GET", "/v1/keys", bob_token).json()["keys"]) == 1

    bob_path = f"/v1/projects/{bob_project_id}/items?name=payment.failed"
    assert client.find_items(bob_token, bob_project_id)["total"] == 0
    assert client.send("DELETE", bob_path, bob_token).json() == {"deleted": 0}

    # Each kind of key works only for its own requests.
    body = {"items": [PAYMENT_FAILED]}
    assert client.send("POST", "/v1/items", alice_token, json=body).status_code == 401
    assert client.send("GET", "/v1/projects", alice_key).status_code == 401
    assert client.find_items(alice_token, alice_project_id)["total"] == 1


def test_filters_and_pages(client):
    session_token = client.log_in_as_new_account("jason@example.com")
    project_id, service_key = client.create_project_with_key(session_token)
    items = [
        create_page_view(user="7", day=2),
        create_page_view(user="42", day=1),
        create_page_view(user=42, day=3),
        PAYMENT_FAILED,
    ]
    client.add_items(service_key, items)

    def find_days(query):
        found_items = client.find_items(session_token, project_id, query)["items"]
        return " ".join(item["timestamp"][8:10] for item in found_items)

    # Newest first, and a tag filter finds a number as well as its text.
    assert find_days("?name=page.viewed") == "03 02 01"
    assert find_days("?tag=user:42") == "03 01"
    assert find_days("?tag=level:error&tag=seconds:1.5") == "01"
    assert find_days("?tag=level:error&tag=user:42") == ""
    assert find_days("?since=2026-12-02T00:00:00Z&until=2026-12-03T00:00:00Z") == "02"

    assert find_days("?name=page.viewed&page=2&limit=2") == "01"
    assert client.find_items(session_token, project_id, "?name=page.viewed&page=2&limit=2")["total"] == 3

    path = f"/v1/projects/{project_id}/items"
    assert client.send("DELETE", path, session_token).status_code == 422
    response = client.send("DELETE", f"{path}?tag=user:42", session_token)
    assert response.json() == {"deleted": 2}
    assert client.find_items(session_token, project_id)["total"] == 2


def test_expired_items_are_hidden_and_then_deleted(client, database):
    session_token = client.log_in_as_new_account("jason@example.com")
    project_id, service_key = client.create_project_with_key(session_token)
    expired_item = {
        "name": "page.viewed",
        "timestamp": "2020-01-01T00:00:00Z",
        "lifespan": 30,
    }
    client.add_items(service_key, [expired_item])
    client.add_items(service_key, [PAYMENT_FAILED])
    assert client.find_items(session_token, project_id)["total"] == 1

    path = "/v1/delete_expired_items"
    assert client.send("GET", path, service_key).status_code == 401
    assert client.send("GET", path, "cron secret").json() == {"deleted": 1}
    assert database.execute("SELECT count(*) FROM items").fetchone()[0] == 1


def test_deleting_a_service_key_stops_only_that_key(client):
    session_token = client.log_in_as_new_account("jason@example.com")
    project = client.create_project(session_token)
    old_key = client.generate_key(session_token, project["id"])
    new_key = client.generate_key(session_token, project["id"])
    client.add_items(old_key["service_key"], [PAYMENT_FAILED])

    response = client.send("DELETE", f"/v1/keys/{old_key['id']}", session_token)
    assert response.status_code == 204

    body = {"items": [PAYMENT_FAILED]}
    response = client.send("POST", "/v1/items", old_key["service_key"], json=body)
    assert response.status_code == 401
    client.add_items(new_key["service_key"], [PAYMENT_FAILED])
    assert client.find_items(session_token, project["id"])["total"] == 2

    listed_keys = client.send("GET", "/v1/keys", session_token).json()["keys"]
    expected_key = {
        "id": new_key["id"],
        "project_id": project["id"],
        "name": "Website",
        "can_delete": False,
    }
    assert listed_keys == [expected_key]


def test_replacing_the_master_key_keeps_details_readable(client, monkeypatch, new_master_key):
    session_token = client.log_in_as_new_account("jason@example.com")
    project_id, service_key = client.create_project_with_key(session_token)
    client.add_items(service_key, [PAYMENT_FAILED])

    replace_master_key()
    monkeypatch.setenv("TELEMETRY_MASTER_KEY", new_master_key)

    assert client.find_items(session_token, project_id)["items"] == [PAYMENT_FAILED]


def test_only_the_owner_reads_and_deletes_items(client):
    alice_token = client.log_in_as_new_account("alice@example.com")
    bob_token = client.log_in_as_new_account("bob@example.com")
    project_id, service_key = client.create_project_with_key(alice_token)
    path = f"/v1/projects/{project_id}/items"
    body = {"items": [PAYMENT_FAILED]}
    assert client.send("POST", path, alice_token, json=body).status_code == 201

    assert client.send("POST", path, bob_token, json=body).status_code == 404
    assert client.send("GET", f"/v1/projects/{project_id}/summary", bob_token).status_code == 404

    for method in ("GET", "DELETE"):
        query = "?name=payment.failed"
        assert client.send(method, f"{path}{query}", bob_token).status_code == 404
        assert client.send(method, f"{path}{query}", service_key).status_code == 401

    assert client.send("GET", "/v1/items", service_key).status_code == 405
    response = client.send("DELETE", "/v1/items?name=payment.failed", service_key)
    assert response.status_code == 403

    response = client.send("DELETE", f"{path}?name=payment.failed", alice_token)
    assert response.json() == {"deleted": 1}


def test_a_service_key_can_be_allowed_to_delete(client):
    session_token = client.log_in_as_new_account("jason@example.com")
    project = client.create_project(session_token)
    other_project_id, other_key = client.create_project_with_key(session_token)
    generated_key = client.generate_key(session_token, project["id"], can_delete=True)
    service_key = generated_key["service_key"]
    assert generated_key["can_delete"]

    items = [
        create_page_view(user="42", day=1),
        create_page_view(user="7", day=1),
    ]
    client.add_items(service_key, items)
    client.add_items(other_key, items)

    # It deletes only what matches, only in its own project, and still cannot read.
    assert client.send("DELETE", "/v1/items", service_key).status_code == 422
    response = client.send("DELETE", "/v1/items?tag=user:42", service_key)
    assert response.json() == {"deleted": 1}
    assert client.find_items(session_token, project["id"])["total"] == 1
    assert client.find_items(session_token, other_project_id)["total"] == 2
    assert client.send("GET", "/v1/items", service_key).status_code == 405


def test_items_are_summarised(client):
    session_token = client.log_in_as_new_account("jason@example.com")
    project_id, service_key = client.create_project_with_key(session_token)

    def create_recording(account, seconds, day):
        return {
            "name": "audio.transcribed",
            "timestamp": f"2026-12-0{day}T23:00:00Z",
            "tags": {
                "account": account,
                "seconds": seconds,
            },
        }

    items = [
        {**create_recording("alice", 30, day=1), "visitor": "alice"},
        {**create_recording("bob", 90.5, day=1), "visitor": "bob"},
        {**create_recording("alice", 10, day=3), "visitor": "alice"},
        create_recording("alice", "not a number", day=3),
        create_page_view(user="7", day=2),
    ]
    client.add_items(service_key, items)

    def summarise(query):
        path = f"/v1/projects/{project_id}/summary{query}"
        return client.send("GET", path, session_token).json()

    summary = summarise("?name=audio.transcribed&group_by=account&sum=seconds&order_by=sum")
    assert summary == {
        "visitors": 2,
        "days": [
            {"start": "2026-12-01", "count": 2, "visitors": 2, "sum": 120.5},
            {"start": "2026-12-03", "count": 2, "visitors": 1, "sum": 10},
        ],
        "months": [
            {"start": "2026-12-01", "count": 4, "visitors": 2, "sum": 130.5},
        ],
        "groups": [
            {"value": "bob", "count": 1, "visitors": 1, "sum": 90.5},
            {"value": "alice", "count": 3, "visitors": 1, "sum": 40},
        ],
        "tags": [
            {"name": "account", "has_numbers": False},
            {"name": "seconds", "has_numbers": True},
        ],
    }

    # Without a tag, items are grouped by name.
    assert summarise("")["groups"] == [
        {"value": "audio.transcribed", "count": 4, "visitors": 2, "sum": 0},
        {"value": "page.viewed", "count": 1, "visitors": 0, "sum": 0},
    ]
    without_user = {"value": None, "count": 4, "visitors": 2, "sum": 0}
    assert summarise("?group_by=user")["groups"][0] == without_user
    nothing = {"visitors": 0, "days": [], "months": [], "groups": [], "tags": []}
    assert summarise("?name=nothing") == nothing


def test_days_start_in_the_time_zone(client):
    session_token = client.log_in_as_new_account("jason@example.com")
    project_id, service_key = client.create_project_with_key(session_token)
    items = [
        {"name": "page.viewed", "timestamp": "2026-11-30T12:59:00Z"},
        {"name": "page.viewed", "timestamp": "2026-11-30T13:00:00Z"},
    ]
    client.add_items(service_key, items)

    def summarise(time_zone):
        path = f"/v1/projects/{project_id}/summary?time_zone={time_zone}"
        return client.send("GET", path, session_token)

    def find_starts(time_zone, period):
        return [found["start"] for found in summarise(time_zone).json()[period]]

    assert find_starts("UTC", "days") == ["2026-11-30"]
    assert find_starts("Australia/Melbourne", "days") == ["2026-11-30", "2026-12-01"]
    assert find_starts("Australia/Melbourne", "months") == ["2026-11-01", "2026-12-01"]
    assert summarise("Nowhere").status_code == 422


def test_groups_can_be_ordered_by_visitors(client):
    session_token = client.log_in_as_new_account("jason@example.com")
    project_id, service_key = client.create_project_with_key(session_token)
    items = [
        {"name": "home.viewed", "visitor": "alice"},
        {"name": "home.viewed", "visitor": "alice"},
        {"name": "home.viewed", "visitor": "alice"},
        {"name": "docs.viewed", "visitor": "alice"},
        {"name": "docs.viewed", "visitor": "bob"},
    ]
    client.add_items(service_key, items)

    def find_group_names(query):
        path = f"/v1/projects/{project_id}/summary{query}"
        groups = client.send("GET", path, session_token).json()["groups"]
        return [group["value"] for group in groups]

    assert find_group_names("") == ["home.viewed", "docs.viewed"]
    assert find_group_names("?order_by=visitors") == ["docs.viewed", "home.viewed"]


def test_bots_and_repeated_items_are_skipped(client):
    session_token = client.log_in_as_new_account("jason@example.com")
    project_id, service_key = client.create_project_with_key(session_token)
    other_project_id, other_key = client.create_project_with_key(session_token)
    facebook_app = "Mozilla/5.0 (Linux; Android 16) Chrome/146.0 Mobile Safari/537.36 MetaIAB Facebook"
    bot = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"
    page_view = {
        **create_page_view(user="42", day=1),
        "id": "0b9f3f5e-6d0c-4a53-9d0e-3f6f0c3a7c11",
        "user_agent": facebook_app,
    }

    def add(key, items):
        return client.send("POST", "/v1/items", key, json={"items": items}).json()

    assert add(service_key, [page_view, page_view]) == {"stored": 1}
    assert add(service_key, [page_view, {"name": "page.viewed", "user_agent": bot}]) == {"stored": 0}
    assert add(service_key, [{"name": "page.viewed", "user_agent": bot}]) == {"stored": 0}
    assert client.find_items(session_token, project_id)["total"] == 1

    # Another project can use the same ID.
    assert add(other_key, [page_view]) == {"stored": 1}
    assert client.find_items(session_token, other_project_id)["total"] == 1


@pytest.mark.parametrize(
    "encryption",
    [
        True,
        False,
    ],
)
def test_visitors_are_only_stored_as_a_hash(client, database, encryption):
    session_token = client.log_in_as_new_account("jason@example.com")
    item = {"name": "page.viewed", "visitor": "203.0.113.7", "user_agent": "Firefox"}

    for _ in range(2):
        _, service_key = client.create_project_with_key(session_token, encryption)
        client.add_items(service_key, [item, item])

    assert "203.0.113.7" not in str(database.execute("SELECT * FROM items").fetchall())

    # The same visitor cannot be recognised in another project.
    query = "SELECT count(DISTINCT visitor_hash) FROM items"
    assert database.execute(query).fetchone()[0] == 2


def test_a_missing_master_key_is_named(client, monkeypatch):
    session_token = client.log_in_as_new_account("jason@example.com")
    monkeypatch.delenv("TELEMETRY_MASTER_KEY")

    response = client.send("POST", "/v1/projects", session_token, json={"name": "Notes"})
    assert response.status_code == 503
    assert "TELEMETRY_MASTER_KEY" in response.json()["detail"]

