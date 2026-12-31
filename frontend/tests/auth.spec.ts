import { expect, test, type Page } from "@playwright/test";

const signIn = async (page: Page, password: string) => {
  await page.getByLabel("Username").fill("user");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
};

const columns = (page: Page) => page.locator('[data-testid^="column-"]');

test("rejects invalid credentials", async ({ page }) => {
  await page.goto("/");
  await signIn(page, "wrong");
  await expect(page.getByText("Incorrect username or password.")).toBeVisible();
  await expect(columns(page)).toHaveCount(0);
});

test("signs in, survives a refresh, and signs out", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByLabel("Username")).toBeVisible();
  await expect(columns(page)).toHaveCount(0);

  await signIn(page, "password");
  await expect(columns(page)).toHaveCount(5);

  await page.reload();
  await expect(columns(page)).toHaveCount(5);

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByLabel("Username")).toBeVisible();

  await page.reload();
  await expect(page.getByLabel("Username")).toBeVisible();
  await expect(columns(page)).toHaveCount(0);
});
