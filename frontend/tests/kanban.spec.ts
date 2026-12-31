import { expect, test, type Page } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.request.post("/api/login", {
    data: { username: "user", password: "password" },
  });
});

test("loads the kanban board", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Kanban Studio" })).toBeVisible();
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(5);
});

test("adds a card to a column", async ({ page }) => {
  await page.goto("/");
  const firstColumn = page.locator('[data-testid^="column-"]').first();
  await firstColumn.getByRole("button", { name: /add a card/i }).click();
  await firstColumn.getByPlaceholder("Card title").fill("Playwright card");
  await firstColumn.getByPlaceholder("Details").fill("Added via e2e.");
  await firstColumn.getByRole("button", { name: /add card/i }).click();
  await expect(firstColumn.getByText("Playwright card")).toBeVisible();
});

test("moves a card between columns", async ({ page }) => {
  await page.goto("/");
  const card = page.getByTestId("card-card-1");
  const targetColumn = page.getByTestId("column-col-review");
  const cardBox = await card.boundingBox();
  const columnBox = await targetColumn.boundingBox();
  if (!cardBox || !columnBox) {
    throw new Error("Unable to resolve drag coordinates.");
  }

  await page.mouse.move(
    cardBox.x + cardBox.width / 2,
    cardBox.y + cardBox.height / 2
  );
  await page.mouse.down();
  await page.mouse.move(
    columnBox.x + columnBox.width / 2,
    columnBox.y + 120,
    { steps: 12 }
  );
  await page.mouse.up();
  await expect(targetColumn.getByTestId("card-card-1")).toBeVisible();
});

for (const { name, offset, expected } of [
  { name: "above the last card", offset: -10, expected: ["card-4", "card-1", "card-5"] },
  { name: "below the last card", offset: 40, expected: ["card-4", "card-5", "card-1"] },
]) {
  test(`drops a card ${name}`, async ({ page }) => {
    // Tall enough to keep the drop point on screen.
    await page.setViewportSize({ width: 1280, height: 1200 });
    await page.goto("/");
    const card = page.getByTestId("card-card-1");
    const lastCard = page.getByTestId("card-card-5");
    const cardBox = await card.boundingBox();
    const lastBox = await lastCard.boundingBox();
    if (!cardBox || !lastBox) {
      throw new Error("Unable to resolve drag coordinates.");
    }

    const targetY = offset < 0 ? lastBox.y + offset : lastBox.y + lastBox.height + offset;
    await page.mouse.move(cardBox.x + cardBox.width / 2, cardBox.y + cardBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(lastBox.x + lastBox.width / 2, targetY, { steps: 12 });
    await page.mouse.up();

    await expect(
      page.getByTestId("column-col-progress").locator("article")
    ).toHaveCount(3);
    const order = await page
      .getByTestId("column-col-progress")
      .locator("article")
      .evaluateAll((cards) => cards.map((el) => el.dataset.testid));
    expect(order).toEqual(expected.map((id) => `card-${id}`));
  });
}

const cardOrder = (page: Page, columnId: string) =>
  page
    .getByTestId(`column-${columnId}`)
    .locator("article")
    .evaluateAll((cards) => cards.map((el) => el.dataset.testid));

test("cancels a drag dropped outside the columns", async ({ page }) => {
  await page.goto("/");
  const cardBox = await page.getByTestId("card-card-4").boundingBox();
  if (!cardBox) {
    throw new Error("Unable to resolve drag coordinates.");
  }

  await page.mouse.move(cardBox.x + cardBox.width / 2, cardBox.y + 30);
  await page.mouse.down();
  await page.mouse.move(60, 60, { steps: 12 });
  await page.mouse.up();

  expect(await cardOrder(page, "col-progress")).toEqual(["card-card-4", "card-card-5"]);
  expect(await cardOrder(page, "col-backlog")).toEqual(["card-card-1", "card-card-2"]);
});

test("moves cards with the keyboard", async ({ page }) => {
  await page.goto("/");
  const handle = page.getByRole("button", { name: "Move Align roadmap themes" });
  const status = page.locator('[id^="DndLiveRegion"]');

  await handle.focus();
  await page.keyboard.press("Space");
  await expect(status).toContainText("card-1");
  await page.keyboard.press("ArrowDown");
  await expect(status).toContainText("over droppable area card-2");
  await page.keyboard.press("Space");
  await expect
    .poll(() => cardOrder(page, "col-backlog"))
    .toEqual(["card-card-2", "card-card-1"]);

  await expect(handle).toBeFocused();
  await page.keyboard.press("Space");
  await expect(status).toContainText("card-1");
  await page.keyboard.press("ArrowRight");
  await expect(status).toContainText("over droppable area card-3");
  await page.keyboard.press("Space");
  await expect
    .poll(() => cardOrder(page, "col-discovery"))
    .toEqual(["card-card-1", "card-card-3"]);
});

test("removes a card with the keyboard", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Delete Align roadmap themes" }).press("Enter");
  await expect(page.getByTestId("card-card-1")).toHaveCount(0);
});

test.describe("touch", () => {
  test.use({ hasTouch: true, viewport: { width: 412, height: 839 } });

  for (const { name, holdMs, expected } of [
    { name: "a press and drag moves a card", holdMs: 400, expected: ["card-card-2", "card-card-1"] },
    { name: "a swipe does not move a card", holdMs: 0, expected: ["card-card-1", "card-card-2"] },
  ]) {
    test(name, async ({ page }) => {
      await page.goto("/");
      const card = page.getByTestId("card-card-1");
      await card.evaluate((el) => el.scrollIntoView({ block: "center" }));
      const from = await card.boundingBox();
      const to = await page.getByTestId("card-card-2").boundingBox();
      if (!from || !to) {
        throw new Error("Unable to resolve drag coordinates.");
      }

      const client = await page.context().newCDPSession(page);
      const x = from.x + from.width / 2;
      const startY = from.y + from.height / 2;
      const distance = to.y + to.height / 2 - startY;
      const touch = (type: "touchStart" | "touchMove" | "touchEnd", y?: number) =>
        client.send("Input.dispatchTouchEvent", {
          type,
          touchPoints: y === undefined ? [] : [{ x, y }],
        });

      await touch("touchStart", startY);
      await page.waitForTimeout(holdMs);
      for (let step = 1; step <= 10; step++) {
        await touch("touchMove", startY + (distance * step) / 10);
      }
      await touch("touchEnd");

      await expect.poll(() => cardOrder(page, "col-backlog")).toEqual(expected);
    });
  }
});

test("wraps long words inside the card", async ({ page }) => {
  await page.goto("/");
  const column = page.getByTestId("column-col-backlog");
  await column.getByRole("button", { name: /add a card/i }).click();
  await column.getByPlaceholder("Card title").fill("W".repeat(80));
  await column.getByRole("button", { name: /^add card/i }).click();

  const card = column.locator("article").last();
  await expect(card).toContainText("WWW");
  expect(await card.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
});
