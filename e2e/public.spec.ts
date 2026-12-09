import { expect, test } from "@playwright/test";

test.describe("public site", () => {
  test("home page shows the brand and leads to campaigns", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/Borges Campaigns/);
    await expect(page.getByRole("banner").getByRole("link").first()).toBeVisible();
    await expect(page.locator("h1").first()).toBeVisible();
    await expect(page.getByRole("contentinfo")).toContainText("Borges");
  });

  test("campaigns list renders (with campaigns or an empty state)", async ({ page }) => {
    await page.goto("/campaigns");
    await expect(page.locator("h1").first()).toBeVisible();
    const links = page.locator('main a[href^="/campaigns/"]');
    if ((await links.count()) > 0) {
      const href = await links.first().getAttribute("href");
      await page.goto(href!);
      await expect(page.locator("h1").first()).toBeVisible();
    }
  });

  test("unknown campaign shows the branded not-found page and isn't indexed", async ({ page }) => {
    await page.goto("/campaigns/this-campaign-does-not-exist");
    await expect(page.getByRole("heading", { name: "We couldn't find that page" })).toBeVisible();
    await expect(page.locator('meta[name="robots"][content*="noindex"]')).not.toHaveCount(0);
    await page.getByRole("link", { name: "Browse campaigns" }).click();
    await expect(page).toHaveURL(/\/campaigns$/);
  });

  test("sign-in and sign-up offer Google only", async ({ page }) => {
    for (const path of ["/login", "/register"]) {
      await page.goto(path);
      await expect(page.getByRole("button", { name: /google/i })).toBeVisible();
      await expect(page.locator('input[type="password"]')).toHaveCount(0);
    }
  });

  test("theme toggle switches to dark mode", async ({ page }) => {
    await page.goto("/");
    const html = page.locator("html");
    const toggle = page.getByRole("button", { name: /theme|dark|light/i }).first();
    await toggle.click();
    const dark = page.getByRole("menuitem", { name: /dark/i });
    if (await dark.isVisible().catch(() => false)) await dark.click();
    await expect(html).toHaveClass(/dark/);
  });
});
