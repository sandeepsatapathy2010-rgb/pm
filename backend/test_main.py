from fastapi.testclient import TestClient

from backend.main import app, static_dir


client = TestClient(app)


def test_hello_endpoint() -> None:
    response = client.get("/api/hello")

    assert response.status_code == 200
    assert response.json() == {"message": "Hello from FastAPI"}


def test_root_serves_frontend_export_or_fallback() -> None:
    title = "Kanban Studio" if static_dir.is_dir() else "Project Management MVP"

    response = client.get("/")

    assert response.status_code == 200
    assert f"<title>{title}</title>" in response.text
