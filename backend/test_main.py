import pytest
from fastapi.testclient import TestClient

from backend.main import static_dir


def test_hello_endpoint(client: TestClient) -> None:
    response = client.get("/api/hello")

    assert response.status_code == 200
    assert response.json() == {"message": "Hello from FastAPI"}


def test_root_serves_frontend_export_or_fallback(client: TestClient) -> None:
    title = "Kanban Studio" if static_dir.is_dir() else "Project Management MVP"

    response = client.get("/")

    assert response.status_code == 200
    assert f"<title>{title}</title>" in response.text


@pytest.mark.parametrize("method", ["GET", "POST", "PUT", "PATCH", "DELETE"])
def test_unknown_api_route_returns_json(client: TestClient, method: str) -> None:
    response = client.request(method, "/api/nope")

    assert response.status_code == 404
    assert response.json() == {"detail": "Not found"}
