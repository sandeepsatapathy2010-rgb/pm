import type { Locator, Page } from "@playwright/test";
import type { BoardData } from "../src/lib/kanban";

const COLUMN_TITLES = ["Backlog", "Discovery", "In Progress", "Review", "Done"];

const SAMPLE_CARDS: [column: number, title: string, details: string][] = [
  [0, "Align roadmap themes", "Draft quarterly themes with impact statements and metrics."],
  [0, "Gather customer signals", "Review support tags, sales notes, and churn feedback."],
  [1, "Prototype analytics view", "Sketch initial dashboard layout and key drill-downs."],
  [2, "Refine status language", "Standardize column labels and tone across the board."],
  [2, "Design card layout", "Add hierarchy and spacing for scanning dense lists."],
  [3, "QA micro-interactions", "Verify hover, focus, and loading states."],
];

// Signs in and puts the shared board back to a known state.
export const resetBoard = async (page: Page) => {
  const { request } = page;
  await request.post("/api/login", { data: { username: "user", password: "password" } });
  const board: BoardData = await (await request.get("/api/board")).json();
  for (const id of Object.keys(board.cards)) {
    await request.delete(`/api/cards/${id}`);
  }
  for (const [index, title] of COLUMN_TITLES.entries()) {
    await request.patch(`/api/columns/${board.columns[index].id}`, { data: { title } });
  }
  for (const [column, title, details] of SAMPLE_CARDS) {
    const columnId = board.columns[column].id;
    await request.post("/api/cards", { data: { columnId, title, details } });
  }
};

export const columns = (page: Page) => page.locator('[data-testid^="column-"]');

export const column = (page: Page, index: number) => columns(page).nth(index);

export const card = (page: Page, title: string) =>
  page.locator('[data-testid^="card-"]', { hasText: title });

export const cardTitles = (page: Page, index: number) =>
  column(page, index).locator("h4");

export const box = async (locator: Locator) => {
  const result = await locator.boundingBox();
  if (!result) {
    throw new Error("Element is not visible.");
  }
  return result;
};
