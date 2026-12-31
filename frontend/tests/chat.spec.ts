import { expect, test, type Page } from "@playwright/test";
import type { BoardData } from "../src/lib/kanban";
import { box, card, cardTitles, column, columns, resetBoard } from "./board";

const ALIGN = "Align roadmap themes";
const GATHER = "Gather customer signals";

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1200 });
  await resetBoard(page);
  await page.goto("/");
  await expect(columns(page)).toHaveCount(5);
});

const openChat = (page: Page) => page.getByRole("button", { name: "Ask AI" }).click();

const ask = async (page: Page, message: string) => {
  await page.getByLabel("Message").fill(message);
  await page.getByLabel("Message").press("Enter");
};

// Stands in for the AI: changes the real board, then answers.
const fakeAI = (page: Page, reply: string, change?: (board: BoardData) => Promise<unknown>) =>
  page.route("**/api/chat", async (route) => {
    await change?.(await (await page.request.get("/api/board")).json());
    const board = await (await page.request.get("/api/board")).json();
    await route.fulfill({ json: { reply, board } });
  });

test("shows the changes the AI makes without a refresh", async ({ page }) => {
  await fakeAI(page, "All done.", async (board) => {
    const [first, second] = board.columns[0].cardIds;
    const { request } = page;
    await request.post("/api/cards", {
      data: { columnId: board.columns[4].id, title: "Made by AI" },
    });
    await request.put(`/api/cards/${first}`, { data: { title: "Edited by AI", details: "" } });
    await request.post(`/api/cards/${first}/move`, {
      data: { columnId: board.columns[3].id, position: 0 },
    });
    await request.delete(`/api/cards/${second}`);
  });
  await openChat(page);
  await ask(page, "Reorganise my board");

  await expect(page.getByText("All done.")).toBeVisible();
  await expect(cardTitles(page, 0)).toHaveCount(0);
  await expect(cardTitles(page, 3)).toHaveText(["Edited by AI", "QA micro-interactions"]);
  await expect(cardTitles(page, 4)).toHaveText(["Made by AI"]);
});

test("reports a server error and keeps the message", async ({ page }) => {
  // The test container has no API key, so this is the backend's real answer.
  await openChat(page);
  await ask(page, "Hello");
  await expect(page.getByText("OPENROUTER_API_KEY is not set")).toBeVisible();
  await expect(page.getByLabel("Message")).toHaveValue("Hello");
  await expect(cardTitles(page, 0)).toHaveText([ALIGN, GATHER]);
});

test("the board can be changed while the AI is thinking", async ({ page }) => {
  let answer = () => {};
  const thinking = new Promise<void>((resolve) => (answer = resolve));
  await fakeAI(page, "Finished.", () => thinking);
  await openChat(page);
  await ask(page, "Take your time");
  await expect(page.getByText("Thinking...")).toBeVisible();

  await page.getByRole("button", { name: `Delete ${ALIGN}` }).click();
  await expect(cardTitles(page, 0)).toHaveText([GATHER]);

  answer();
  await expect(page.getByText("Finished.")).toBeVisible();
  await expect(cardTitles(page, 0)).toHaveText([GATHER]);
});

test("cards can be dragged beside the open chat but not into it", async ({ page }) => {
  await openChat(page);
  const chat = await box(page.getByRole("complementary", { name: "AI chat" }));
  const drag = async (x: number, y: number) => {
    await card(page, ALIGN).hover();
    const from = await box(card(page, ALIGN));
    await page.mouse.move(from.x + 40, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(x, y, { steps: 12 });
    await page.mouse.up();
  };

  const cardBox = await box(card(page, ALIGN));
  await drag(chat.x + 100, cardBox.y + 40);
  await expect(cardTitles(page, 0)).toHaveText([ALIGN, GATHER]);

  // Dragging towards the chat scrolls the columns sideways, so scroll back.
  await card(page, ALIGN).scrollIntoViewIfNeeded();
  const target = await box(column(page, 1));
  await drag(target.x + target.width / 2, target.y + 100);
  await expect(cardTitles(page, 0)).toHaveText([GATHER]);
  await expect(cardTitles(page, 1)).toHaveText([ALIGN, "Prototype analytics view"]);
});

test("the chat fits a phone and keeps the conversation when closed", async ({ page }) => {
  await fakeAI(page, "Hello there.");
  await openChat(page);
  await ask(page, "Hi");
  await expect(page.getByText("Hello there.")).toBeVisible();

  await page.setViewportSize({ width: 375, height: 667 });
  const chat = await box(page.getByRole("complementary", { name: "AI chat" }));
  expect(chat).toMatchObject({ x: 0, y: 0, width: 375, height: 667 });
  await expect(page.getByRole("button", { name: "Send" })).toBeInViewport();

  await page.getByRole("button", { name: "Close chat" }).click();
  await expect(page.getByText("Hello there.")).toBeHidden();
  await expect(page.getByRole("button", { name: "Ask AI" })).toBeFocused();
  await openChat(page);
  await expect(page.getByText("Hello there.")).toBeVisible();
});
