import { expect, test, type Page } from "@playwright/test";
import { box, card, cardTitles, column, columns, resetBoard } from "./board";

const ALIGN = "Align roadmap themes";
const GATHER = "Gather customer signals";
const PROTOTYPE = "Prototype analytics view";
const REFINE = "Refine status language";
const DESIGN = "Design card layout";
const QA = "QA micro-interactions";

test.beforeEach(async ({ page }) => {
  // Tall enough to keep every card and drop point on screen.
  await page.setViewportSize({ width: 1280, height: 1200 });
  await resetBoard(page);
  await page.goto("/");
  await expect(columns(page)).toHaveCount(5);
});

const saved = (page: Page, method: string) =>
  page.waitForResponse(
    (response) => response.request().method() === method && response.ok()
  );

const drag = async (page: Page, title: string, x: number, y: number) => {
  const from = await box(card(page, title));
  await page.mouse.move(from.x + 40, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(x, y, { steps: 12 });
  await page.mouse.up();
};

test("adds a card that survives a refresh", async ({ page }) => {
  const backlog = column(page, 0);
  await backlog.getByRole("button", { name: "Add a card" }).click();
  await backlog.getByLabel("Card title").fill("Playwright card");
  await backlog.getByLabel("Details").fill("Added via e2e.");
  await backlog.getByRole("button", { name: "Add card" }).click();
  await expect(cardTitles(page, 0)).toHaveText([ALIGN, GATHER, "Playwright card"]);

  await page.reload();
  await expect(cardTitles(page, 0)).toHaveText([ALIGN, GATHER, "Playwright card"]);
  await expect(card(page, "Playwright card")).toContainText("Added via e2e.");
});

test("edits a card and keeps the change after a refresh", async ({ page }) => {
  await page.getByRole("button", { name: `Edit ${ALIGN}` }).click();
  const title = column(page, 0).getByLabel("Card title");
  await expect(title).toHaveValue(ALIGN);
  // Spaces matter here: the key also starts a keyboard drag.
  await title.press("End");
  await title.pressSequentially(" for next year");
  await column(page, 0).getByLabel("Details").fill("Updated details");
  await column(page, 0).getByRole("button", { name: "Save" }).click();
  await expect(cardTitles(page, 0)).toHaveText([`${ALIGN} for next year`, GATHER]);

  await page.reload();
  await expect(cardTitles(page, 0)).toHaveText([`${ALIGN} for next year`, GATHER]);
  await expect(card(page, ALIGN)).toContainText("Updated details");
});

test("cancels an edit", async ({ page }) => {
  await page.getByRole("button", { name: `Edit ${ALIGN}` }).click();
  await column(page, 0).getByLabel("Card title").fill("Discarded");
  await column(page, 0).getByRole("button", { name: "Cancel" }).click();
  await expect(cardTitles(page, 0)).toHaveText([ALIGN, GATHER]);
});

test("deletes a card with the keyboard for good", async ({ page }) => {
  await page.getByRole("button", { name: `Delete ${ALIGN}` }).press("Enter");
  await expect(cardTitles(page, 0)).toHaveText([GATHER]);
  await page.reload();
  await expect(cardTitles(page, 0)).toHaveText([GATHER]);
});

test("renames a column and keeps the change after a refresh", async ({ page }) => {
  await page.getByLabel("Backlog column title").fill("Ideas");
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Ideas column title")).toHaveValue("Ideas");
  await page.reload();
  await expect(page.getByLabel("Ideas column title")).toHaveValue("Ideas");
});

for (const { name, offset, expected } of [
  { name: "above", offset: -10, expected: [REFINE, ALIGN, DESIGN] },
  { name: "below", offset: 20, expected: [REFINE, DESIGN, ALIGN] },
]) {
  test(`drops a card ${name} the last card and saves it`, async ({ page }) => {
    const last = await box(card(page, DESIGN));
    const y = offset < 0 ? last.y + offset : last.y + last.height + offset;
    const move = saved(page, "POST");
    await drag(page, ALIGN, last.x + last.width / 2, y);
    await expect(cardTitles(page, 2)).toHaveText(expected);
    await move;

    await page.reload();
    await expect(cardTitles(page, 2)).toHaveText(expected);
    await expect(cardTitles(page, 0)).toHaveText([GATHER]);
  });
}

test("drops a card into an empty column", async ({ page }) => {
  const target = await box(column(page, 4));
  await drag(page, ALIGN, target.x + target.width / 2, target.y + 200);
  await expect(cardTitles(page, 4)).toHaveText([ALIGN]);
});

test("cancels a drag dropped outside the columns", async ({ page }) => {
  await drag(page, REFINE, 60, 60);
  await expect(cardTitles(page, 2)).toHaveText([REFINE, DESIGN]);
  await expect(cardTitles(page, 0)).toHaveText([ALIGN, GATHER]);
});

test("puts a card back when the move cannot be saved", async ({ page }) => {
  await page.route("**/api/cards/*/move", (route) => route.abort());
  const target = await box(card(page, QA));
  await drag(page, ALIGN, target.x + target.width / 2, target.y + 10);
  await expect(page.getByText("Could not save that change.")).toBeVisible();
  await expect(cardTitles(page, 0)).toHaveText([ALIGN, GATHER]);
  await expect(cardTitles(page, 3)).toHaveText([QA]);
});

test("returns to sign in when the session ends", async ({ page }) => {
  await page.context().clearCookies();
  await page.getByRole("button", { name: `Delete ${ALIGN}` }).click();
  await expect(page.getByLabel("Username")).toBeVisible();
});

test("moves cards with the keyboard", async ({ page }) => {
  const handle = page.getByRole("button", { name: `Move ${ALIGN}` });
  const status = page.locator('[id^="DndLiveRegion"]');

  await handle.focus();
  await page.keyboard.press("Space");
  await expect(status).toContainText(ALIGN);
  await page.keyboard.press("ArrowDown");
  await expect(status).toHaveText(`${ALIGN} is over ${GATHER}.`);
  await page.keyboard.press("Space");
  await expect(cardTitles(page, 0)).toHaveText([GATHER, ALIGN]);

  await expect(handle).toBeFocused();
  await page.keyboard.press("Space");
  await expect(status).toContainText(ALIGN);
  await page.keyboard.press("ArrowRight");
  await expect(status).toHaveText(`${ALIGN} is over ${PROTOTYPE}.`);
  await page.keyboard.press("Space");
  await expect(cardTitles(page, 1)).toHaveText([ALIGN, PROTOTYPE]);
});

test("wraps long words inside the card", async ({ page }) => {
  const backlog = column(page, 0);
  await backlog.getByRole("button", { name: "Add a card" }).click();
  await backlog.getByLabel("Card title").fill("W".repeat(80));
  await backlog.getByRole("button", { name: "Add card" }).click();
  const longCard = card(page, "WWW");
  await expect(longCard).toBeVisible();
  expect(await longCard.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
});

test.describe("touch", () => {
  test.use({ hasTouch: true });

  for (const { name, holdMs, expected } of [
    { name: "a press and drag moves a card", holdMs: 400, expected: [GATHER, ALIGN] },
    { name: "a swipe does not move a card", holdMs: 0, expected: [ALIGN, GATHER] },
  ]) {
    test(name, async ({ page }) => {
      await page.setViewportSize({ width: 412, height: 839 });
      await card(page, ALIGN).evaluate((el) => el.scrollIntoView({ block: "center" }));
      const from = await box(card(page, ALIGN));
      const to = await box(card(page, GATHER));

      const client = await page.context().newCDPSession(page);
      const x = from.x + 40;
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

      await expect(cardTitles(page, 0)).toHaveText(expected);
    });
  }
});
