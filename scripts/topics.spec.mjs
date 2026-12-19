import { expect, test } from "@playwright/test";

const baseURL = process.env.AE_TEST_URL || "http://127.0.0.1:5174";
test.use({ baseURL, reducedMotion: "reduce" });

test("related links stay under their own dashboard topics across breakpoints", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("ae.analytics.disabled", "1"));
  await page.goto("/#topics");
  await page.evaluate(() => document.fonts.ready);
  const links = [
    ["Agent supply", "/stats/what-is-the-agent-economy"],
    ["Standards adoption", "/agentic-commerce"],
  ];
  for (const width of [1440, 1081, 820, 640, 320]) {
    await page.setViewportSize({ width, height: 900 });
    const row = [];
    for (const [title, href] of links) {
      const column = page.locator("#topics .topic-column").filter({ hasText: title });
      const heading = await column.locator("strong").boundingBox();
      const link = await column.locator('a[href="' + href + '"]').boundingBox();
      expect(link.x).toBeCloseTo(heading.x, 0);
      expect(link.y).toBeGreaterThan(heading.y + heading.height);
      expect(link.x + link.width).toBeLessThanOrEqual(width);
      row.push(link);
    }
    if (width > 640) expect(row[0].y).toBeCloseTo(row[1].y, 0);
    else expect(row[1].y).toBeGreaterThan(row[0].y + row[0].height);
  }
});
