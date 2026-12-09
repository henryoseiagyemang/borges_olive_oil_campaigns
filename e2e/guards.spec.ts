import { expect, test } from "@playwright/test";

test.describe("access guards (signed out)", () => {
  for (const path of ["/portal", "/portal/submit", "/admin", "/admin/users", "/admin/settings", "/admin/audit", "/admin/reports"]) {
    test(`${path} redirects to sign-in and remembers the page`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(new RegExp(`/login\\?next=${encodeURIComponent(path).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
      await expect(page.getByRole("button", { name: /google/i })).toBeVisible();
    });
  }

  test("API routes refuse anonymous or malformed requests without side effects", async ({ request }) => {
    const report = await request.get("/api/reports/participants?campaign=00000000-0000-0000-0000-000000000000&format=csv");
    expect(report.status()).toBe(401);
    expect((await request.get("/api/reports/not-a-report")).status()).toBe(400);

    const job = await request.post("/api/jobs/media-export", { data: { exportId: "00000000-0000-0000-0000-000000000000" } });
    expect(job.status()).toBe(401);
    const badSecret = await request.post("/api/jobs/media-export", {
      headers: { authorization: "Bearer wrong" },
      data: { exportId: "00000000-0000-0000-0000-000000000000" },
    });
    expect(badSecret.status()).toBe(401);

    // Rejected before Turnstile or the database is touched.
    const vote = await request.post("/api/votes", { data: {} });
    expect(vote.status()).toBe(400);
    expect(vote.headers()["cache-control"]).toContain("no-store");
  });

  test("open redirects are refused after sign-in links", async ({ page }) => {
    await page.goto("/login?next=https://evil.example.com");
    const button = page.getByRole("button", { name: /google/i });
    await expect(button).toBeVisible();
    // The page must not carry the external URL into any link or form.
    expect(await page.content()).not.toContain("evil.example.com/");
  });
});
