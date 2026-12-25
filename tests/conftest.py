import base64, os, psycopg, pytest
from importlib.resources import files
from pathlib import Path

from fastapi.testclient import TestClient
from mre_auth import accounts
from mre_auth.database import connect_to_database
from mre_encryption.core import create_key
from psycopg.conninfo import make_conninfo

from app.main import app


SERVICE_FOLDER = Path(__file__).parent.parent
AUTH_TABLES = sorted(files("mre_auth.tables").iterdir(), key=lambda file: file.name)
SERVICE_TABLES = sorted((SERVICE_FOLDER / "database").iterdir())


def create_encoded_key():
    return base64.b64encode(create_key().raw_bytes).decode()


class TelemetryClient:
    def __init__(self):
        self.http = TestClient(app)

    def send(self, method, path, key=None, **options):
        headers = {}

        if key is not None:
            headers["Authorization"] = f"Bearer {key}"

        return self.http.request(method, path, headers=headers, **options)

    def log_in_as_new_account(self, email):
        with connect_to_database() as connection:
            account_id = accounts.sign_up(connection, email, "a long password")
            return accounts.create_session(connection, account_id)

    def create_project(self, session_token, encryption=True):
        body = {
            "name": "Notes",
            "encryption": encryption,
        }
        return self.send("POST", "/v1/projects", session_token, json=body).json()

    def generate_key(self, session_token, project_id, **options):
        body = {
            "project_id": project_id,
            "name": "Website",
            **options,
        }
        response = self.send("POST", "/v1/keys/generate", session_token, json=body)
        assert response.status_code == 201
        return response.json()

    def create_project_with_key(self, session_token, encryption=True):
        project = self.create_project(session_token, encryption)
        generated_key = self.generate_key(session_token, project["id"])
        return project["id"], generated_key["service_key"]

    def add_items(self, service_key, items):
        response = self.send("POST", "/v1/items", service_key, json={"items": items})
        assert response.status_code == 201

    def find_items(self, session_token, project_id, query=""):
        return self.send("GET", f"/v1/projects/{project_id}/items{query}", session_token).json()


@pytest.fixture
def database(monkeypatch):
    """
    Create empty tables in their own Postgres schema, so that the tests leave
    any other tables in the database alone.
    """
    database_url = make_conninfo(
        os.environ["TEST_DATABASE_URL"],
        options="-c search_path=telemetry_test",
    )
    monkeypatch.setenv("DATABASE_URL", database_url)
    monkeypatch.setenv("TELEMETRY_MASTER_KEY", create_encoded_key())
    monkeypatch.setenv("CRON_SECRET", "cron secret")

    with psycopg.connect(database_url, autocommit=True) as connection:
        connection.execute("DROP SCHEMA IF EXISTS telemetry_test CASCADE")
        connection.execute("CREATE SCHEMA telemetry_test")

        for file in [*AUTH_TABLES, *SERVICE_TABLES]:
            connection.execute(file.read_bytes())

        yield connection
        connection.execute("DROP SCHEMA telemetry_test CASCADE")


@pytest.fixture
def client(database):
    return TelemetryClient()


@pytest.fixture
def new_master_key(monkeypatch):
    encoded_key = create_encoded_key()
    monkeypatch.setenv("NEW_TELEMETRY_MASTER_KEY", encoded_key)
    return encoded_key
