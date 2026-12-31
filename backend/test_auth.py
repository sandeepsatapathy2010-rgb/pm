import pytest
from fastapi.testclient import TestClient

from backend import auth
from backend.conftest import VALID


def test_me_requires_sign_in(client: TestClient) -> None:
    assert client.get("/api/me").status_code == 401


def test_login_starts_a_session(client: TestClient) -> None:
    response = client.post("/api/login", json=VALID)

    assert response.status_code == 200
    cookie = response.headers["set-cookie"].lower()
    assert "httponly" in cookie
    assert "samesite=strict" in cookie
    assert client.get("/api/me").json() == {"username": "user"}


@pytest.mark.parametrize(
    "credentials",
    [
        {"username": "user", "password": "wrong"},
        {"username": "nobody", "password": "password"},
    ],
)
def test_login_rejects_invalid_credentials(
    client: TestClient, credentials: dict[str, str]
) -> None:
    response = client.post("/api/login", json=credentials)

    assert response.status_code == 401
    assert "set-cookie" not in response.headers


@pytest.mark.parametrize("password", ["", "password"])
def test_nobody_can_sign_in_without_a_configured_password(
    client: TestClient, monkeypatch: pytest.MonkeyPatch, password: str
) -> None:
    monkeypatch.setitem(auth.USERS, "user", "")

    response = client.post("/api/login", json={"username": "user", "password": password})

    assert response.status_code == 401


def test_unknown_session_is_rejected(client: TestClient) -> None:
    client.cookies.set("session", "forged")

    assert client.get("/api/me").status_code == 401


def test_logout_ends_the_session_on_the_server(client: TestClient) -> None:
    client.post("/api/login", json=VALID)
    token = client.cookies["session"]

    assert client.post("/api/logout").status_code == 204
    assert "session" not in client.cookies

    client.cookies.set("session", token)
    assert client.get("/api/me").status_code == 401
