from fastapi.testclient import TestClient

from backend.main import app


client = TestClient(app)


def test_hello_endpoint() -> None:
    response = client.get("/api/hello")

    assert response.status_code == 200
    assert response.json() == {"message": "Hello from FastAPI"}


def test_root_serves_static_fallback_in_source_checkout() -> None:
    response = client.get("/")

    assert response.status_code == 200
