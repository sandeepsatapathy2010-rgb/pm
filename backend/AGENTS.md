# Backend

## Purpose

The backend is a Python FastAPI application that provides the API and serves the
static Next.js export at `/`.

## Runtime

- Python 3.12 or newer.
- `uv` manages dependencies and runs the application.
- Uvicorn runs FastAPI in Docker.
- SQLite will be the local database.

## Structure

- `backend/main.py` creates the FastAPI application, including sign-in and in-memory sessions.
- `backend/test_auth.py` covers sign-in, sessions, and sign-out.
- `backend/static/index.html` is the source-checkout fallback root page.
- `backend/test_main.py` covers the initial API and the page served at `/`.

## API conventions

- Public API routes use the `/api` prefix.
- Routes that need a signed-in user depend on `current_user`, which returns 401 otherwise.
- JSON request and response bodies are preferred.
- Database mutations must validate IDs and ownership.
- Secrets come from environment variables and must never be returned or logged.

## Static serving

FastAPI serves `frontend/out` when that directory exists. The Docker image copies the
Next.js static export into that location. For source-checkout tests, the backend uses
the fallback page in `backend/static`.

## Test commands

- Run backend tests inside Docker or a Python 3.12 `uv` environment.
- Add focused API and database tests beside backend modules.