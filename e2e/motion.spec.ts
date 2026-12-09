import { expect, test } from "@playwright/test";

/**
 * Motion safety: entrances never leave content hidden, and reduced motion
 * removes movement (elements end where they belong, fully visible).
 */
for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test(`hero content is visible and in place after load (${reducedMotion})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await page.goto("/");
    const h1 = page.locator("h1").first();
    await expect(h1).toBeVisible();
    // Let the one-time entrance finish (the longest is well under a second).
    await page.waitForTimeout(1200);
    const style = await h1.evaluate((el) => {
      const s = getComputedStyle(el);
      return { opacity: s.opacity, transform: s.transform };
    });
    expect(style.opacity).toBe("1");
    expect(["none", "matrix(1, 0, 0, 1, 0, 0)"]).toContain(style.transform);
  });
}

test("reduced motion: entrance uses a fade, not movement", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const name = await page.locator("h1.enter").first().evaluate((el) => getComputedStyle(el).animationName);
  expect(name).toBe("enter-fade");
});
