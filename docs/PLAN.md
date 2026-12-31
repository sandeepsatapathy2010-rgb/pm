# Project Management MVP Plan

## Phase 1: Plan and baseline

- [x] Review repository guidance and existing frontend behavior.
- [x] Document the frontend structure in `frontend/AGENTS.md`.
- [x] Expand this plan with implementation steps, tests, and success criteria.
- [x] Review and approve this plan before implementation.

**Success criteria**
- The plan covers all work from local scaffolding through AI chat.
- Each phase has implementation steps, verification commands, and explicit acceptance criteria.
- The frontend baseline is accurately documented.

**Status:** Approved.

## Phase 2: Docker and application scaffolding

- [x] Create the FastAPI backend package and application entry point.
- [x] Add `uv` dependencies and a Python Docker build.
- [x] Create the Next.js production export configuration.
- [x] Add a FastAPI route that serves the static Next.js export at `/`.
- [x] Add a backend health or example API route.
- [x] Add Mac, Linux, and Windows start and stop scripts.
- [x] Add Docker build and run configuration.
- [x] Return to the documented Docker commands if root-cause debugging is needed.

**Tests**
- Build the Docker image.
- Start the container using each platform script where available.
- GET `/` and confirm the static application shell is returned.
- GET `/api/hello` or the selected example endpoint and confirm JSON output.
- GET the API endpoint with a missing service dependency and confirm a clear error response.
- Stop the container using each platform script and confirm it exits.

**Success criteria**
- One container serves both the static frontend and backend.
- The example API call succeeds.
- Start and stop scripts work on their supported platforms.
- No host-only runtime assumption is required.

**Status:** Complete. The Windows scripts have not been tested. The missing-dependency test does not apply yet because the API has no dependencies.

## Phase 3: Static frontend integration

- [x] Configure Next.js for static export.
- [x] Copy or build the frontend export into the Docker image.
- [x] Confirm FastAPI serves Next.js routes and assets.
- [x] Preserve the existing Kanban demo behavior.
- [x] Run frontend unit and browser tests after static export changes.

**Tests**
- Run `npm run test:unit`.
- Run `npm run test:e2e`.
- Build the Next.js export.
- Load `/` in Docker and verify all five demo columns and existing cards.
- Verify static assets and client-side navigation do not depend on the Next.js server.

**Success criteria**
- `/` displays the demo Kanban board from the static export.
- Existing column rename, card add/delete, and drag/drop behavior remain functional.
- The static export loads cleanly in Docker.

**Status:** Complete.

## Phase 4: Sign-in experience

- [x] Add a sign-in screen for the hardcoded `user` / `password` credentials.
- [x] Gate board rendering behind successful sign-in.
- [x] Add a logout action that removes the active session state.
- [x] Keep the implementation simple and suitable for future real authentication.
- [x] Decide whether sign-in state is browser-only or backend-session-backed; document it before implementation.

**Tests**
- Unauthenticated `/` shows sign-in instead of the board.
- Valid credentials display the board.
- Invalid credentials show an error and leave the board hidden.
- Logout returns to sign-in.
- Refresh behavior matches the chosen session-state approach.
- Unit tests cover credential validation and session rendering.
- Browser tests cover sign-in, invalid sign-in, board access, and logout.

**Success criteria**
- Only successful `user` / `password` sign-in reveals the board.
- Logout is immediate and complete.
- No board data is exposed through the sign-in UI.

**Later change:** The password is no longer hardcoded. It is set as `APP_PASSWORD` in `.env`.

**Decision:** Sign-in is backend-session-backed. The backend keeps sessions in memory, keyed by a random token held in an HTTP-only, SameSite=Strict cookie. A session survives a page refresh and ends on sign-out, when the browser closes, or when the backend restarts.

**Status:** Complete.

## Phase 5: Database modeling

- [x] Propose a normalized SQLite schema for users, boards, columns, cards, and AI chat history if persisted.
- [x] Save the proposed schema as JSON in `docs/`.
- [x] Document relationships, identifiers, ordering, timestamps, constraints, and future-migration assumptions.
- [x] Include the MVP rule that each user has one board.
- [x] Include fixed column IDs and rename support without allowing MVP column creation or deletion.
- [x] Request user sign-off before implementation.

**Tests**
- Validate the JSON schema is parseable and internally consistent.
- Review foreign-key relationships and one-board-per-user constraints.
- Review card ordering and stable move behavior.
- Confirm that hardcoded credentials map to a future user record.

**Success criteria**
- The database proposal is complete enough to implement without guessing.
- The user explicitly approves it.
- The schema supports multiple future users and one board per user for MVP.

**Status:** Approved. See `DATABASE.md` and `schema.json`. AI chat history is not stored.

## Phase 6: Backend board API

- [x] Create or migrate SQLite database if it does not exist.
- [x] Add the user and board data model.
- [x] Seed the hardcoded user and default board data.
- [x] Add board read and update API routes.
- [x] Expose card create, edit, delete, and move operations.
- [x] Expose fixed-column rename operations.
- [x] Keep API behavior typed and validate malformed requests.
- [x] Preserve stable card and column ordering.

**Tests**
- Unit-test database creation on a missing database.
- Unit-test each model and API operation.
- Verify the board belongs to the requested user.
- Verify an unknown user cannot read or mutate another board.
- Test rename, add, edit, delete, reorder, and cross-column move.
- Test invalid IDs and malformed payloads.
- Test that two API updates do not lose card order or unrelated cards.
- Run the full backend test suite.

**Success criteria**
- A fresh database is created and seeded automatically.
- All board mutations persist and survive restart.
- Board operations remain consistent under repeated requests.

**Status:** Complete.

## Phase 7: Frontend and backend persistence

- [x] Replace demo `useState` board initialization with backend loading.
- [x] Add API calls for board loading and mutations.
- [x] Add card editing to the existing UI.
- [x] Keep drag/drop, rename, add, edit, and delete behavior responsive.
- [x] Add loading, empty, and mutation-error states.
- [x] Refresh local state only after a successful mutation or from the authoritative response.
- [x] Preserve the existing visual design and color scheme.

**Tests**
- Unit-test API client functions and board state updates.
- Test loading, mutation success, mutation failure, and optimistic UI rollback if used.
- Browser-test login and persistence across refresh.
- Browser-test card editing and deletion.
- Browser-test rename persistence.
- Browser-test add and drag/drop persistence across refresh.
- Run unit and end-to-end suites.

**Success criteria**
- The board has no source-of-truth dependency on frontend initial demo state.
- Every supported board action persists.
- Reloading restores the same board.
- UI failures are visible and do not silently corrupt state.

**Status:** Complete. Card moves are shown before the server confirms them and are undone if saving fails.

## Phase 8: OpenRouter connectivity

- [x] Add an OpenRouter client using `OPENROUTER_API_KEY`.
- [x] Configure `openai/gpt-oss-120b` as the MVP model.
- [x] Add a backend connectivity endpoint or service method.
- [x] Prevent API keys from being exposed to the frontend or logs.
- [x] Document local environment-variable setup.

**Tests**
- Run a `2 + 2` connectivity call.
- Verify the response contains `4`.
- Test missing API key handling.
- Test OpenRouter transport or authentication failure handling with controlled mocks.
- Confirm secrets do not appear in API responses or logs.

**Success criteria**
- The backend receives a successful OpenRouter response for `2 + 2`.
- Failure states are explicit and do not leak credentials.

**Status:** Complete. The live `2 + 2` check returned 4.

## Phase 9: AI structured board operations

- [x] Send the current board JSON, user question, and conversation history to OpenRouter.
- [x] Request Structured Outputs with the assistant response and optional board update.
- [x] Validate AI output against a strict backend schema.
- [x] Convert board updates into validated board operations.
- [x] Support creating, editing, moving, and deleting one or more cards as determined by the AI.
- [x] Support column renaming if included in the structured output contract.
- [x] Persist accepted updates and return the resulting board.

**Tests**
- Unit-test structured-output parsing and schema rejection.
- Test create/edit/move/delete operations and mixed multi-card updates.
- Test empty updates and no-op behavior.
- Test invalid card IDs, invalid column IDs, unknown fields, and partial updates.
- Verify board JSON is included in AI requests.
- Verify conversation history is included and bounded or summarized consistently.
- Test authorization for the signed-in user.
- Run end-to-end mocked OpenRouter tests before live connectivity tests.

**Success criteria**
- AI responses conform to the structured contract.
- Invalid AI output never directly mutates the database.
- A valid board update is persisted and returned atomically.
- The assistant response and board state stay consistent.

**Status:** Complete. `POST /api/chat` takes a message and the conversation so far, and returns a reply and the board. The last 20 messages of history are sent. In live tests, 60 of 60 add, move and delete requests were carried out correctly.

## Phase 10: AI chat sidebar

- [x] Add a responsive sidebar to the Kanban workspace.
- [x] Add message history and an input with submit/loading states.
- [x] Call the backend AI chat endpoint.
- [x] Display assistant responses without exposing raw tool or system data.
- [x] Apply returned board updates and refresh the board automatically.
- [x] Preserve board state and chat behavior across resizes and refreshes as defined.
- [x] Match the established navy, blue, purple, yellow, and gray visual system.

**Tests**
- Unit-test sidebar state, send flow, loading, and errors.
- Browser-test send and assistant response.
- Browser-test AI-created, edited, moved, and deleted cards using mocked backend responses.
- Verify the board refreshes after a board update.
- Verify chat remains usable beside the board on desktop and is usable on smaller screens.
- Test keyboard submission and accessible labels.
- Run full unit and browser suites.

**Success criteria**
- The sidebar supports a complete AI chat flow.
- Valid AI board updates immediately refresh the visible board.
- Invalid or failed AI operations show a clear error and do not corrupt the board.

**Status:** Complete. The conversation is kept while the sidebar is closed and clears on refresh or sign-out.

## Overall verification

- [x] Run frontend lint and unit tests.
- [x] Run frontend Playwright tests.
- [x] Run backend unit and API tests.
- [x] Build the Docker image.
- [x] Start and stop the application through the platform scripts.
- [x] Smoke-test sign-in, persistence, drag/drop, editing, and AI chat.
- [x] Confirm no secrets or local-only credentials are committed.

**Status:** Complete on macOS with Chrome. The Windows scripts have not been tested.
