# Code Review

Date: 2026-12-30
Scope: the whole repository as it stands in the working tree, including staged, uncommitted work on top of `ae223d6`.

## Status

All findings are fixed except L1, which needs a decision from the owner. The rest of this report describes the code as it was reviewed.

- M6 was fixed with H3 because Next.js 16.5.3 type-checks the test files during the build and failed on them. The suggested `typecheck` script was not added.
- After H3, `npm audit` reports 0 vulnerabilities in production dependencies. 7 remain in dev-only test tools (2 critical, 5 moderate); clearing them needs the major upgrade to Vitest 5.
- H2 is covered by a new unit test and two browser tests that check card order.
- M1, M2 and M3 are covered by new browser tests. For M3, mouse and touch can still drag from anywhere on a card; the new handle is what keyboard and screen reader users operate.
- Also fixed: the dev server logged a hydration warning because dnd-kit's generated IDs differed between server and browser. `DndContext` now has a fixed `id`.
- Also fixed: drag announcements for screen readers now use card and column titles rather than IDs.
- Since Phase 7 the browser tests always run against a temporary database, so the base URL override suggested in M7 was removed.

## Summary

The code is small, readable and in line with the "keep it simple" standard. Board state is cleanly normalized, `moveCard` is a pure function, and one container serves the whole app. All existing tests and lint pass.

There are 17 findings: 4 high, 7 medium and 6 low. The most important are:

1. The container downloads packages from the internet at every fresh start, and exits if it cannot.
2. Cards cannot be dragged to the end of a column that already has cards.
3. Next.js 16.1.6 has known critical advisories.
4. Python dependencies are not locked.

Fix these four before starting Phase 4. None requires a design change.

Features that `docs/PLAN.md` schedules for later (sign-in, persistence, card editing, AI chat) are not counted as defects.

## How this was checked

- All application source, configuration, scripts and docs were read.
- Lint, 6 unit tests, 2 backend tests and 3 browser tests were run. The browser tests passed against both the dev server and the container.
- Findings marked "Reproduced" were observed in the built container, a real browser or a tool's output. Those marked "By inspection" come from reading the code.
- Not tested: the Windows scripts, and browsers other than Chrome.

## High priority

### H1. The container installs packages at startup and fails offline [Fixed]

`Dockerfile:16` - Reproduced

The image is built with `uv sync --no-dev`, but the start command is plain `uv run`, which also installs the dev dependencies. Every new container therefore downloads pytest, httpx and others before the server starts. With networking disabled, the container exited with code 1 on a DNS error.

This makes startup depend on PyPI, and puts test tools in the running app.

**Action:** change the start command to `uv run --no-dev uvicorn ...`. With that change, the same image started normally with no network. The documented test command (`docker compose run --rm app uv run python -m pytest backend`) is separate and still installs dev dependencies when needed.

### H2. Cards cannot be dropped at the end of a column that has cards [Fixed]

`frontend/src/lib/kanban.ts:149`, `frontend/src/components/KanbanBoard.tsx:138` - Reproduced

When a card is dropped below the last card in another column, it lands above that card. Dropping `card-1` below the last card of In Progress gave `card-4, card-1, card-5`. Dropping it in the empty space under the only card in Review gave `card-1, card-6`.

`closestCorners` picks the nearest card rather than the column, and `moveCard` always inserts before the card it is given. The existing browser test only checks that the card reached the column, not its position.

**Action:** decide between "before" and "after" by comparing the dragged card's position with the target card's in `handleDragEnd`, and pass that to `moveCard`. Add a unit test for inserting after a card, and make the browser test check card order.

### H3. Next.js version has known critical vulnerabilities [Fixed]

`frontend/package.json:21` - Reproduced with `npm audit`

Production dependencies have 7 vulnerable packages (1 critical, 4 high, 2 moderate). Including dev dependencies it is 28 (6 critical, 14 high). The critical one is `next` 16.1.6, whose advisories include remote code execution.

Actual exposure is limited. The advisories mostly concern Next.js server features, and the container serves only static files. The dev server and the build still run the vulnerable code.

**Action:** upgrade `next` and `eslint-config-next` together to 16.5.3, the version `npm audit` recommends, then run `npm audit fix` without `--force`. Rerun lint, build, unit and browser tests.

### H4. Python dependencies are not locked [Fixed]

`Dockerfile:11`, `pyproject.toml` - Reproduced

There is no `uv.lock` in the repository. The Dockerfile's `uv.lock*` pattern hides this, so each uncached build resolves the newest versions allowed by the `>=` ranges. Two builds of the same commit can differ, and a new release can break the build.

**Action:** run `uv lock`, commit `uv.lock`, change the Dockerfile line to `COPY pyproject.toml uv.lock ./`, and use `uv sync --locked --no-dev`.

## Medium priority

### M1. Dropping a card outside the board moves it [Fixed]

`frontend/src/components/KanbanBoard.tsx:138` - Reproduced

`closestCorners` always returns a target, however far away. Dropping `card-4` on the page header moved it from In Progress to the top of Backlog. Users expect that to cancel the drag. Once Phase 7 is in place, the accidental move would be saved.

**Action:** use a collision strategy that first requires the pointer to be within a column (`pointerWithin`), then picks the closest card. Fix together with H2.

### M2. Cards cannot be moved by touch [Fixed]

`frontend/src/components/KanbanBoard.tsx:22`, `frontend/src/components/KanbanCard.tsx` - Reproduced with emulated touch input

Only `PointerSensor` is configured, and cards have `touch-action: auto`. On an emulated phone, a vertical swipe on a card scrolled the page and the card did not move.

**Action:** use `MouseSensor` plus `TouchSensor` with a short press delay, so swiping still scrolls the page.

### M3. Cards cannot be moved by keyboard, though screen readers say they can [Fixed]

`frontend/src/components/KanbanBoard.tsx:22`, `frontend/src/components/KanbanCard.tsx:29` - Reproduced

Cards are focusable and carry the instruction "To pick up a draggable item, press the space bar", but no `KeyboardSensor` is registered, so nothing happens. The card also has `role="button"` with a real Remove button inside it, which is invalid nesting.

**Action:** add `KeyboardSensor` with `sortableKeyboardCoordinates`. Put the drag attributes and listeners on a dedicated handle rather than the whole card, so that Space or Enter on Remove does not start a drag. Add a keyboard browser test.

### M4. The app is reachable from the local network [Fixed]

`compose.yml:7` - By inspection; Docker reported the port bound to `0.0.0.0` and `[::]`

The MVP is meant to run locally, but anyone on the same network can reach port 8000, subject to the host firewall. This matters more from Phase 4, when the login is `user` / `password`, and from Phase 8, when requests spend OpenRouter credit.

**Action:** change the mapping to `"127.0.0.1:8000:8000"`.

### M5. Unknown API routes return an HTML page [Fixed]

`backend/main.py:17` - Reproduced

`GET /api/nope` returns the Next.js 404 page as HTML, because the static files mounted at `/` catch everything unmatched. `POST` to the same path returns 405 instead of 404. Frontend code that parses errors as JSON will fail confusingly.

**Action:** before Phase 6, add a catch-all for `/api/{path:path}` that returns a JSON 404. Register it after the real API routes and before the static mount.

### M6. Type checking fails on the test files [Fixed]

`frontend/src/test/vitest.d.ts:1` - Reproduced

`npx tsc --noEmit` reports missing names such as `describe`, `it` and `expect`. The file references `vitest`, but the tests use global functions, which are declared in `vitest/globals`. There is no type-check script, so this goes unnoticed.

**Action:** reference `vitest/globals` instead (adding this reference cleared all the errors) and add a `"typecheck": "tsc --noEmit"` script.

### M7. Test gaps [Fixed]

`backend/test_main.py:16`, `frontend/tests/kanban.spec.ts:40`, `frontend/playwright.config.ts:16` - By inspection

- `test_root_serves_static_fallback_in_source_checkout` checks only for status 200. In Docker the real frontend is served, so the fallback is never exercised, yet the test passes.
- The browser tests cover the dev server only. The shipped static export is not tested by any project command.
- `reuseExistingServer: true` means the tests can silently run against a different project already using port 3000.
- Bare `pytest` fails with `ModuleNotFoundError: No module named 'backend'`; only `python -m pytest` works.

**Action:** assert on page content in the backend test and rename it to match what it checks. Allow the Playwright base URL to be overridden so the same tests can run against port 8000. Set `reuseExistingServer: false`. Add `pythonpath = ["."]` under `[tool.pytest.ini_options]`.

## Low priority

### L1. Text contrast is below the accessibility guideline

`frontend/src/app/globals.css` - Calculated

Gray `#888888` on white is 3.54:1, and blue `#209dd7` on white is 3.06:1. WCAG AA asks for 4.5:1 for small text, and both colors are used at 12 to 14px. Purple and navy pass easily.

**Action:** these colors are set in `AGENTS.md`, so this is the owner's decision. Darker shades for small text would keep the palette recognizable.

### L2. Column title and card form labelling [Fixed]

`frontend/src/components/KanbanColumn.tsx:44-46`, `frontend/src/components/NewCardForm.tsx:32` - Blank title and duplicate labels reproduced; the rest by inspection

- A column can be renamed to an empty string, leaving no visible title.
- All five title inputs have the same label, "Column title", so screen reader users cannot tell them apart.
- The title input removes the focus outline and provides no replacement.
- The card form relies on placeholders instead of labels.

**Action:** restore the previous title when a blank one is submitted, add a visible focus style, and give the inputs distinct labels. In Phase 7, save the title on blur or Enter; the current handler fires on every keystroke and would send one request per character.

### L3. Long words overflow the card [Fixed]

`frontend/src/components/KanbanCard.tsx:33` - Reproduced

An unbroken 80-character title made the content 1234px wide inside a 223px card and pushed the Remove button outside it. A long URL would do the same.

**Action:** add `min-w-0 break-words` to the text container.

### L4. The container runs as root [Fixed]

`Dockerfile` - Reproduced

The risk is low for a local app, but it is easy to fix now and harder once a database volume with root-owned files exists.

**Action:** add a non-root user before Phase 6, and make sure it owns the database directory.

### L5. Unused and generated files [Fixed]

By inspection

- `frontend/test-results/.last-run.json` is a generated file but is tracked by git.
- The five SVGs in `frontend/public/` are unused template files.
- The `useMemo` at `frontend/src/components/KanbanBoard.tsx:28` only returns its input.
- The `start` script in `frontend/package.json:8` does not apply to a static export.
- "1 cards" is shown for a column with one card (`KanbanColumn.tsx:39`).

**Action:** untrack the generated file and add `/test-results/` to `frontend/.gitignore`. Remove the unused items and fix the plural.

### L6. Documentation is out of date [Fixed]

By inspection

- `AGENTS.md` ("Starting Point") says the frontend is not designed for Docker; it now is.
- `AGENTS.md` says `.env` exists in the project root; it does not. There is no `.env.example`.
- The Phase 2 and 3 checkboxes in `docs/PLAN.md` are unticked although most of that work exists.

**Action:** update these, and add an `.env.example` containing only the variable name.

## Security notes

- No API keys were found in a pattern search of the git history, and `.env` is ignored by both git and the Docker build.
- The app currently has no user data, authentication or outbound calls, so its attack surface is small. M4 is the main item to settle before that changes.

## Prepare for upcoming phases

These are not defects today, but will be if missed:

- **Phase 4 (sign-in):** use a server-side session with an HTTP-only, SameSite cookie. Phase 6 needs the server to know who the user is, so browser-only sign-in would have to be redone.
- **Phase 6 (database):** `compose.yml` has no volume. Without one, `stop.sh` runs `docker compose down`, which removes the container and the SQLite file with it.
- **Phase 7 (persistence):** card IDs are currently generated in the browser. Let the server generate them.
- **Phase 9 (AI):** treat card text and model output as untrusted. Validate every operation on the server and apply each batch in one transaction.

## Action plan

| Order | Action | Findings | Size |
|---|---|---|---|
| 1 | Commit the current work on a branch, so fixes can be reviewed separately | - | Small |
| 2 | Fix the Docker setup: start command, lockfile, localhost-only port | H1, H4, M4 | Small |
| 3 | Upgrade Next.js and apply safe audit fixes | H3 | Small |
| 4 | Fix drag and drop: end of column, drops outside the board, touch, keyboard | H2, M1, M2, M3 | Medium |
| 5 | Fix type checking and test gaps | M6, M7 | Small |
| 6 | Clean up unused files, card overflow and docs | L3, L5, L6 | Small |
| 7 | Improve titles and labels; decide on contrast | L1, L2 | Small |
| 8 | Before Phase 6: JSON 404s, non-root user, database volume | M5, L4 | Small |

After each step, rerun lint, unit, backend and browser tests, including the browser tests against the container.
