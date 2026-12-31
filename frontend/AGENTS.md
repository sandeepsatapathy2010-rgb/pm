# Frontend

## Purpose

The frontend is a Next.js 16, React 19, TypeScript application that currently provides a
client-side demo of a single five-column Kanban board.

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
  - Owns current board state in React.
  - Initializes from `initialData` in `src/lib/kanban.ts`.
  - Provides drag/drop context, column rename, card add, and card delete behavior.
  - Configures mouse, touch, and keyboard dragging. Dropping outside every column cancels.
- `src/components/KanbanColumn.tsx`
  - Renders one fixed demo column.
  - Provides a column title input and add-card form.
- `src/components/KanbanCard.tsx`
  - Renders a sortable card. Mouse and touch drag from anywhere on the card; the handle
    button is the keyboard control.
  - Provides delete behavior.
- `src/components/NewCardForm.tsx`
  - Provides inline card creation.
- `src/components/KanbanCardPreview.tsx`
  - Renders the drag overlay card.

## Board model

`src/lib/kanban.ts` defines `BoardData`, `Column`, `Card`, initial demo data, card ID creation,
and the `moveCard` helper.

The demo currently has five fixed columns:

- Backlog
- Discovery
- In Progress
- Review
- Done

Cards are stored by ID and are also referenced by ID in each column's `cardIds` array.

## Existing behavior

- Columns can be renamed.
- Cards can be created in a column.
- Cards can be deleted.
- Cards can be reordered within a column.
- Cards can be moved between columns.
- Board state is in-memory only and resets on page reload.
- Users sign in and out through the backend; `src/lib/auth.ts` holds the API calls.
- The board API exists in the backend but is not used here yet. There is no persistence, card editing, or AI chat yet.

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
- `npm run test:e2e` runs Playwright against a container it starts itself.
- `npm run test:all` runs unit and browser tests.

## Testing files

- `src/components/KanbanBoard.test.tsx` covers board rendering and basic interactions.
- `src/lib/kanban.test.ts` covers card move behavior.
- `src/components/AuthGate.test.tsx` covers sign-in, sign-out, and their errors.
- `tests/auth.spec.ts` covers sign-in, refresh, and sign-out in the browser.
- `tests/kanban.spec.ts` covers browser loading, card creation, and mouse, touch, and
  keyboard movement.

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
- Replace demo state with backend-backed state in a focused integration change.
- Add card editing only after the backend card update contract is approved.
- Keep AI board updates server-validated before they reach the UI.
