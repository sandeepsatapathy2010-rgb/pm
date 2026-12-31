# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Requirements, technical decisions, color scheme and coding standards are in AGENTS.md:

@AGENTS.md

`backend/`, `frontend/` and `scripts/` each have their own AGENTS.md; read the relevant one before working there. If you change behavior they describe, update them.

## Commands

Full app (from the repo root, serves on http://localhost:8000):

```bash
./scripts/start.sh   # docker compose up --build -d
./scripts/stop.sh
```

Backend tests (from the repo root; needs Python 3.12+ and `uv`):

```bash
uv run python -m pytest backend
uv run python -m pytest backend/test_main.py::test_hello_endpoint   # single test
```

Use `python -m pytest`, not bare `pytest`: the tests import `backend.main`, which only resolves when the repo root is on `sys.path`.

Without `uv` on the host, run them in the container. Source is copied into the image, not mounted, so rebuild first:

```bash
docker compose build && docker compose run --rm app uv run python -m pytest backend
```

Frontend (from `frontend/`):

```bash
npm ci
npm run dev                                    # port 3000, no backend
npm run lint
npm run build                                  # static export to frontend/out
npm run test:unit
npx vitest run src/lib/kanban.test.ts          # single file
npx vitest run -t "renames a column"           # single test by name
npm run test:e2e                               # needs: npx playwright install chromium
npx playwright test -g "moves a card"          # single e2e test
```

Playwright starts the dev server on port 3000, but reuses anything already listening there. Make sure it is this app and not another project.

## Architecture

One container serves everything. The Dockerfile builds the Next.js app as a static export (`output: "export"`), copies it to `frontend/out`, and FastAPI (`backend/main.py`) serves it at `/`. There is no Next.js server in production, so API routes, server actions and other server-only Next.js features are unavailable; `npm run start` does not apply. Server behavior belongs in FastAPI under `/api`.

- **Route order matters.** `backend/main.py` mounts static files at `/`, which catches every path not already matched. Register API routes above the mount.
- **Two modes for `/`.** If `frontend/out` exists at import time, FastAPI serves it; otherwise it serves the placeholder `backend/static/index.html`. A stale local `frontend/out` will be served silently when running the backend outside Docker.
- **Board state** lives entirely in `KanbanBoard.tsx`, in memory. `BoardData` is normalized: `cards` is a map by ID, and each column's ordered `cardIds` is the only record of a card's position. Adding or deleting a card must update both. Column and card IDs share one lookup in `moveCard` (`src/lib/kanban.ts`), because a drop target can be either, so they must never collide.

## Status

The app is being built in the phases in `docs/PLAN.md`. Sign-in, SQLite, persistence, card editing and AI chat are described in AGENTS.md but not implemented yet. The checkboxes for phases 2 and 3 are unticked even though the Docker, static export and script files exist, so check the code rather than relying on them. Phase 5 (database schema) requires user sign-off before implementation.
