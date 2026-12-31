import os
import secrets
from typing import Annotated

from fastapi import APIRouter, Cookie, Depends, HTTPException, Response
from pydantic import BaseModel

SESSION_COOKIE = "session"
# The password comes from .env, so it is never in the code.
USERS = {"user": os.environ.get("APP_PASSWORD", "")}
sessions: dict[str, str] = {}

router = APIRouter(prefix="/api")


class Credentials(BaseModel):
    username: str
    password: str


class User(BaseModel):
    username: str


def current_user(session: Annotated[str | None, Cookie()] = None) -> User:
    if session not in sessions:
        raise HTTPException(status_code=401, detail="Not signed in")
    return User(username=sessions[session])


CurrentUser = Annotated[User, Depends(current_user)]


@router.post("/login")
def login(credentials: Credentials, response: Response) -> User:
    expected = USERS.get(credentials.username)
    # An unset password must not let anyone in with an empty one.
    if not expected or not secrets.compare_digest(
        expected.encode(), credentials.password.encode()
    ):
        raise HTTPException(status_code=401, detail="Invalid username or password")
    token = secrets.token_urlsafe(32)
    sessions[token] = credentials.username
    response.set_cookie(SESSION_COOKIE, token, httponly=True, samesite="strict")
    return User(username=credentials.username)


@router.post("/logout", status_code=204)
def logout(
    response: Response, session: Annotated[str | None, Cookie()] = None
) -> None:
    sessions.pop(session, None)
    response.delete_cookie(SESSION_COOKIE, httponly=True, samesite="strict")


@router.get("/me")
def me(user: CurrentUser) -> User:
    return user
