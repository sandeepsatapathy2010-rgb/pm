# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Requirements, technical decisions, color scheme and coding standards are in AGENTS.md:

@AGENTS.md

`backend/`, `frontend/` and `scripts/` each have their own AGENTS.md; read the relevant one before working there. If you change behavior they describe, update them.

## Commands

Every `docker compose` command needs `APP_PASSWORD`, the password for the username `user`. Copy `.env.example` to `.env` and set it there.

Full app (from the repo root, serves on http://localhost:8000):

```bash
./scripts/start.sh   # docker compose up --build -d
./scripts/stop.sh
```

Backend tests (from the repo root; needs Python 3.12+ and `uv`):

```bash
uv run pytest backend
uv run pytest backend/test_main.py::test_hello_endpoint   # single test
```

Without `uv` on the host, run them in the container. Source is copied into the image, not mounted, so rebuild first:

```bash
docker compose build && docker compose run --rm app uv run pytest backend
```

Check the OpenRouter key and model with one real call, which should print 4. The key goes in `.env` (copy `.env.example`):

```bash
docker compose build && docker compose run --rm app uv run --no-dev python -m backend.ai
```

Frontend (from `frontend/`):

```bash
npm ci
npm run dev                                    # port 3000, forwards /api to the container on 8000
npm run lint
npm run build                                  # static export to frontend/out
npm run test:unit
npx vitest run src/lib/kanban.test.ts          # single file
npx vitest run -t "renames a column"           # single test by name
npm run test:e2e                               # needs: npx playwright install chromium
npx playwright test -g "edits a card"          # single e2e test
```

Sign-in needs the backend, so start the container before using `npm run dev`. Playwright builds, starts and stops the container itself, and fails if port 8000 is already in use. The browser tests reset the board, so they run against a temporary database (`compose.test.yml`); never point them at a running app.

## Architecture

One container serves everything. The Dockerfile builds the Next.js app as a static export (`output: "export"`), copies it to `frontend/out`, and FastAPI (`backend/main.py`) serves it at `/`. There is no Next.js server in production, so API routes, server actions and other server-only Next.js features are unavailable. Server behavior belongs in FastAPI under `/api`.

- **Route order matters.** `backend/main.py` mounts static files at `/`, which catches every path not already matched. Register API routes above the mount, and above the `/api/{path}` catch-all that returns JSON 404s.
- **Two modes for `/`.** If `frontend/out` exists at import time, FastAPI serves it; otherwise it serves the placeholder `backend/static/index.html`. A stale local `frontend/out` will be served silently when running the backend outside Docker.
- **Sessions** are held in memory in `backend/auth.py`, so a backend restart signs everyone out. Protect new routes with a `CurrentUser` parameter. `AuthGate.tsx` asks `/api/me` on load and shows either the sign-in form or the board.
- **`next.config.ts` differs by mode.** The static export cannot use rewrites, so the `/api` forwarding exists only under `npm run dev`.
- **Database access** goes through `transaction()` in `backend/database.py`, which takes the write lock up front so concurrent card moves cannot overwrite each other. The operations in `backend/board.py` take an open transaction, so several can be combined into one all-or-nothing change. Every board change returns the whole board. The design is in `docs/DATABASE.md`.
- **AI changes** (`backend/chat.py`): the model returns a reply and a list of operations, which run through the same functions and validation as the user's own edits, in one transaction. The AI call itself happens outside any transaction because it is slow. The shape of the operations and the placement of the board in the prompt were chosen from live measurements; the comments there explain why. Simulated tests cannot catch a prompt regression, so try real requests after changing either.
- **After an AI reply** the sidebar does not use the board in the response. It asks `KanbanBoard` to reload the board through the save queue, because the user may have changed it while the AI was thinking.
- **Board state** in `KanbanBoard.tsx` mirrors the server. Every change goes through its `save` function, which sends requests one at a time and falls back to the last saved board on failure. Only card moves are shown before the server confirms them. `BoardData` is normalized: `cards` is a map by ID, and each column's ordered `cardIds` is the only record of a card's position. Column and card IDs share one lookup in `moveCard` (`src/lib/kanban.ts`), because a drop target can be either, so they must never collide.

## Status

The app is being built in the phases in `docs/PLAN.md`; all ten are complete. Open review findings are in `docs/code_review.md`.
