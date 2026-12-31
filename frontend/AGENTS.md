# Frontend

## Purpose

The frontend is a Next.js 16, React 19, TypeScript application that provides a
single five-column Kanban board, saved through the backend API.

## Routes

- `src/app/page.tsx` renders `AuthGate`.
- `src/app/layout.tsx` defines metadata, global styles, and display/body fonts.
- `src/app/globals.css` defines Tailwind imports and shared project CSS variables.

## Components

- `src/components/AuthGate.tsx`
  - Checks the session on load and shows `SignInForm` or `KanbanBoard`.
- `src/components/SignInForm.tsx`
  - Provides the sign-in form and its errors.
- `src/components/KanbanBoard.tsx`
  - Loads the board from the API and owns its state in React.
  - Saves every change through `save`, which queues requests and restores the last saved
    board on failure. Card moves show immediately; other changes wait for the server.
  - Provides drag/drop context and screen reader announcements.
  - Configures mouse, touch, and keyboard dragging. Dropping outside every column cancels.
- `src/components/ChatSidebar.tsx`
  - Holds the AI conversation and stays mounted while closed.
- `src/components/KanbanColumn.tsx`
  - Renders one fixed column.
  - Provides a column title input, saved on blur or Enter, and an add-card form.
- `src/components/KanbanCard.tsx`
  - Renders a sortable card. Mouse and touch drag from anywhere on the card; the handle
    button is the keyboard control.
  - Provides edit and delete behavior.
- `src/components/CardForm.tsx`
  - Provides the title and details form shared by adding and editing.
- `src/components/NewCardForm.tsx`
  - Provides inline card creation.
- `src/components/KanbanCardPreview.tsx`
  - Renders the drag overlay card.

## Board model

`src/lib/kanban.ts` defines `BoardData`, `Column`, `Card`, and the `moveCard` helper.
`src/lib/api.ts` holds the board API calls. IDs and the sample board come from the backend.

There are five fixed columns, named as follows until the user renames them:

- Backlog
- Discovery
- In Progress
- Review
- Done

Cards are stored by ID and are also referenced by ID in each column's `cardIds` array.

## Existing behavior

- Columns can be renamed.
- Cards can be created in a column.
- Cards can be edited and deleted.
- Cards can be reordered within a column.
- Cards can be moved between columns.
- Every change is saved and survives a page reload.
- Users sign in and out through the backend; `src/lib/auth.ts` holds the API calls.
- An expired session returns the user to the sign-in form.
- The AI chat opens beside the board, or over it on small screens. The conversation is not
  saved.

## Libraries

- Next.js and React for the UI.
- Tailwind CSS 4 for styling.
- `dnd-kit` for drag and drop.
- Vitest and Testing Library for unit/component tests.
- Playwright for browser tests.

## Scripts

- `npm run dev` starts the development server, which forwards `/api` to the container on port 8000.
- `npm run build` builds the application.
- `npm run lint` runs ESLint.
- `npm run test:unit` runs Vitest.
- `npm run test:e2e` runs Playwright against a container it starts itself, with a
  temporary database set up by `compose.test.yml`.
- `npm run test:all` runs unit and browser tests.

## Testing files

- `src/components/KanbanBoard.test.tsx` covers loading, saving, and save failures.
- `src/lib/api.test.ts` covers the board API calls.
- `src/lib/kanban.test.ts` covers card move behavior.
- `src/components/AuthGate.test.tsx` covers sign-in, sign-out, and their errors.
- `tests/auth.spec.ts` covers sign-in, refresh, and sign-out in the browser.
- `src/components/ChatSidebar.test.tsx` covers the conversation and its errors.
- `tests/chat.spec.ts` covers the chat in the browser with a simulated AI.
- `tests/kanban.spec.ts` covers saving, editing, failures, and mouse, touch, and keyboard
  movement. `tests/board.ts` resets the board before each test.

## Styling

Keep the established CSS variables and color palette:

- Yellow: `#ecad0a`
- Blue: `#209dd7`
- Purple: `#753991`
- Dark navy: `#032147`
- Gray text: `#888888`

## Future integration constraints

- Keep column count fixed at five for MVP.
- Preserve stable IDs in board state and API payloads.
- Keep AI board updates server-validated before they reach the UI.
