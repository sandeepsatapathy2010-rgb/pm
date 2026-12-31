import secrets
from pathlib import Path
from typing import Annotated

from fastapi import Cookie, Depends, FastAPI, HTTPException, Response
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

app = FastAPI(title="Project Management MVP")

SESSION_COOKIE = "session"
USERS = {"user": "password"}
sessions: dict[str, str] = {}


class Credentials(BaseModel):
    username: str
    password: str


class User(BaseModel):
    username: str


def current_user(session: Annotated[str | None, Cookie()] = None) -> User:
    if session not in sessions:
        raise HTTPException(status_code=401, detail="Not signed in")
    return User(username=sessions[session])


@app.get("/api/hello")
def hello() -> dict[str, str]:
    return {"message": "Hello from FastAPI"}


@app.post("/api/login")
def login(credentials: Credentials, response: Response) -> User:
    if USERS.get(credentials.username) != credentials.password:
        raise HTTPException(status_code=401, detail="Invalid username or password")
    token = secrets.token_urlsafe(32)
    sessions[token] = credentials.username
    response.set_cookie(SESSION_COOKIE, token, httponly=True, samesite="strict")
    return User(username=credentials.username)


@app.post("/api/logout", status_code=204)
def logout(
    response: Response, session: Annotated[str | None, Cookie()] = None
) -> None:
    sessions.pop(session, None)
    response.delete_cookie(SESSION_COOKIE, httponly=True, samesite="strict")


@app.get("/api/me")
def me(user: Annotated[User, Depends(current_user)]) -> User:
    return user


static_dir = Path(__file__).resolve().parent.parent / "frontend" / "out"
if static_dir.is_dir():
    app.mount("/", StaticFiles(directory=static_dir, html=True), name="frontend")
else:
    fallback_file = Path(__file__).resolve().parent / "static" / "index.html"

    @app.get("/", include_in_schema=False)
    def fallback_root() -> FileResponse:
        return FileResponse(fallback_file)
