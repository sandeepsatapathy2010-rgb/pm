# Backend

## Purpose

The backend is a Python FastAPI application that provides the API and serves the
static Next.js export at `/`.

## Runtime

- Python 3.12 or newer.
- `uv` manages dependencies and runs the application.
- Uvicorn runs FastAPI in Docker.
- SQLite is the local database, stored in `data/app.db`.

## Structure

- `backend/main.py` creates the FastAPI application and serves the frontend.
- `backend/auth.py` provides sign-in and in-memory sessions.
- `backend/database.py` creates the database and provides transactions.
- `backend/board.py` provides the board operations and API routes.
- `backend/ai.py` calls OpenRouter.
- `backend/chat.py` answers chat messages and applies the board changes the AI proposes.
- `backend/test_chat.py` covers it with a fake AI.
- `backend/test_ai.py` covers it with simulated responses; tests never call OpenRouter.
- `backend/conftest.py` gives each test a temporary database.
- `backend/test_board.py` covers the board API, ownership, ordering, and persistence.
- `backend/test_auth.py` covers sign-in, sessions, and sign-out.
- `backend/static/index.html` is the source-checkout fallback root page.
- `backend/test_main.py` covers the initial API and the page served at `/`.

## API conventions

- Public API routes use the `/api` prefix.
- Routes that need a signed-in user take a `CurrentUser` parameter, which returns 401 otherwise.
- Board changes return the whole updated board. IDs that do not belong to the user return 404.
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