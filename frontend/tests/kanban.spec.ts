import { expect, test } from "@playwright/test";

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
