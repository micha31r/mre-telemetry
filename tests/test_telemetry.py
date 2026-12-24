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
    _, service_key = client.create_project_with_key(session_token, encryption)
    client.add_items(service_key, [PAYMENT_FAILED])

    found = client.find_items(service_key)
    assert found["items"] == [PAYMENT_FAILED]
    assert found["total"] == 1

    stored_row = database.execute("SELECT items::text FROM items").fetchone()[0]
    stored_details = database.execute("SELECT encrypted_details FROM items").fetchone()[0]
    assert (PRIVATE_TEXT in stored_row) is not encryption
    assert (stored_details is not None) is encryption

    # Logging out ends the session, while the service key keeps working.
    client.send("POST", "/v1/logout", session_token)
    assert client.send("GET", "/v1/projects", session_token).status_code == 401
    assert client.find_items(service_key)["total"] == 1


def test_an_account_reaches_only_its_own_data(client):
    alice_token = client.log_in_as_new_account("alice@example.com")
    bob_token = client.log_in_as_new_account("bob@example.com")
    alice_project_id, alice_key = client.create_project_with_key(alice_token)
    _, bob_key = client.create_project_with_key(bob_token)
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

    assert client.find_items(bob_key)["total"] == 0
    response = client.send("DELETE", "/v1/items?name=payment.failed", bob_key)
    assert response.json() == {"deleted": 0}

    # Each kind of key works only for its own requests.
    assert client.send("GET", "/v1/items", alice_token).status_code == 401
    assert client.send("GET", "/v1/projects", alice_key).status_code == 401
    assert client.find_items(alice_key)["total"] == 1


def test_filters_and_pages(client):
    session_token = client.log_in_as_new_account("jason@example.com")
    _, service_key = client.create_project_with_key(session_token)
    items = [
        create_page_view(user="7", day=2),
        create_page_view(user="42", day=1),
        create_page_view(user=42, day=3),
        PAYMENT_FAILED,
    ]
    client.add_items(service_key, items)

    def find_days(query):
        found_items = client.find_items(service_key, query)["items"]
        return " ".join(item["timestamp"][8:10] for item in found_items)

    # Newest first, and a tag filter finds a number as well as its text.
    assert find_days("?name=page.viewed") == "03 02 01"
    assert find_days("?tag=user:42") == "03 01"
    assert find_days("?tag=level:error&tag=seconds:1.5") == "01"
    assert find_days("?tag=level:error&tag=user:42") == ""
    assert find_days("?since=2026-12-02T00:00:00Z&until=2026-12-03T00:00:00Z") == "02"

    assert find_days("?name=page.viewed&page=2&limit=2") == "01"
    assert client.find_items(service_key, "?name=page.viewed&page=2&limit=2")["total"] == 3

    assert client.send("DELETE", "/v1/items", service_key).status_code == 422
    response = client.send("DELETE", "/v1/items?tag=user:42", service_key)
    assert response.json() == {"deleted": 2}
    assert client.find_items(service_key)["total"] == 2


def test_expired_items_are_hidden_and_then_deleted(client, database):
    session_token = client.log_in_as_new_account("jason@example.com")
    _, service_key = client.create_project_with_key(session_token)
    expired_item = {
        "name": "page.viewed",
        "timestamp": "2020-01-01T00:00:00Z",
        "lifespan": 30,
    }
    client.add_items(service_key, [expired_item])
    client.add_items(service_key, [PAYMENT_FAILED])
    assert client.find_items(service_key)["total"] == 1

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

    assert client.send("GET", "/v1/items", old_key["service_key"]).status_code == 401
    assert client.find_items(new_key["service_key"])["items"] == [PAYMENT_FAILED]

    listed_keys = client.send("GET", "/v1/keys", session_token).json()["keys"]
    expected_key = {
        "id": new_key["id"],
        "project_id": project["id"],
        "name": "Website",
    }
    assert listed_keys == [expected_key]


def test_replacing_the_master_key_keeps_details_readable(client, monkeypatch, new_master_key):
    session_token = client.log_in_as_new_account("jason@example.com")
    _, service_key = client.create_project_with_key(session_token)
    client.add_items(service_key, [PAYMENT_FAILED])

    replace_master_key()
    monkeypatch.setenv("TELEMETRY_MASTER_KEY", new_master_key)

    assert client.find_items(service_key)["items"] == [PAYMENT_FAILED]


def test_the_owner_reaches_items_with_their_login(client):
    alice_token = client.log_in_as_new_account("alice@example.com")
    bob_token = client.log_in_as_new_account("bob@example.com")
    project_id, service_key = client.create_project_with_key(alice_token)
    client.add_items(service_key, [PAYMENT_FAILED])
    path = f"/v1/projects/{project_id}/items"

    found = client.send("GET", path, alice_token).json()
    assert found["items"] == [PAYMENT_FAILED]

    page_view = create_page_view(user="42", day=1)
    response = client.send("POST", path, alice_token, json={"items": [page_view]})
    assert response.status_code == 201
    assert client.find_items(service_key)["total"] == 2

    response = client.send("DELETE", f"{path}?name=page.viewed", alice_token)
    assert response.json() == {"deleted": 1}

    # Another account and a service key cannot use these requests.
    assert client.send("GET", path, bob_token).status_code == 404
    assert client.send("POST", path, bob_token, json={"items": [page_view]}).status_code == 404
    assert client.send("DELETE", f"{path}?name=payment.failed", bob_token).status_code == 404
    assert client.send("GET", path, service_key).status_code == 401
    assert client.send("DELETE", path, alice_token).status_code == 422


def test_a_missing_master_key_is_named(client, monkeypatch):
    session_token = client.log_in_as_new_account("jason@example.com")
    monkeypatch.delenv("TELEMETRY_MASTER_KEY")

    response = client.send("POST", "/v1/projects", session_token, json={"name": "Notes"})
    assert response.status_code == 503
    assert "TELEMETRY_MASTER_KEY" in response.json()["detail"]

