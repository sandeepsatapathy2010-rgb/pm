# Kanban Studio

A project management app with one Kanban board and an AI assistant that can read and change it.

![The board with the AI chat open beside it](docs/screenshot.png)

## Features

- Sign in to a board with five columns that you can rename
- Add, edit, delete and move cards by mouse, touch or keyboard
- Ask the AI about the board, or tell it what to change
- Changes are saved in a local SQLite database

## Run it

You need [Docker Desktop](https://www.docker.com/products/docker-desktop/). The AI chat also needs an [OpenRouter](https://openrouter.ai/keys) API key; the rest works without one.

1. Copy the settings file:

   ```bash
   cp .env.example .env
   ```

2. In `.env`, set `APP_PASSWORD` to a password of your choice and add your `OPENROUTER_API_KEY`. Git ignores this file; keep it private.

3. Start the app:

   ```bash
   ./scripts/start.sh
   ```

4. Open http://localhost:8000 and sign in as `user` with your password.

Stop it with `./scripts/stop.sh`. Your board is kept in `data/`. On Windows, use the `.bat` or `.ps1` scripts instead; these have not been tested.

## Good to know

- The app is meant to run on your own computer. It is not ready to be put online.
- Each chat message sends the whole board to OpenRouter and the AI provider it chooses.
- The AI makes changes right away, including deletions, and there is no undo.

## How it is built

| Part | Technology |
|---|---|
| Frontend | Next.js, React, TypeScript, Tailwind CSS, dnd-kit |
| Backend | Python, FastAPI, SQLite |
| AI | `openai/gpt-oss-120b` through OpenRouter |

One Docker container runs everything: FastAPI serves both the API and the built frontend. The AI only proposes changes. The backend checks them against the same rules as your own edits and applies all of them or none.

See [CLAUDE.md](CLAUDE.md) for development commands and architecture, and [docs/](docs) for the plan, database design and code review.

## Credits

Built by Sandeep Satapathy with Claude Code, starting from [Ed Donner's course project](https://github.com/ed-donner/pm).
