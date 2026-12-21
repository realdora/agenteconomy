// Run against a local build with "playwright test scripts/updates.spec.mjs --browser=webkit".
import { expect, test } from "@playwright/test";

const source = process.env.AE_TEST_URL || "http://127.0.0.1:5174";
const site = "https://agenteconomy.test";
test.use({
  baseURL: site,
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true,
});

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("ae.analytics.disabled", "1"));
  // Use the production HTTPS policy even when the local build serves HTTP.
  // WebKit upgrades loopback asset URLs too, so serve the same origin throughout.
  await page.route(site + "/**", async route => {
    const url = route.request().url().replace(site, source);
    await route.fulfill({ response: await route.fetch({ url }) });
  });
});

async function openFromMenu(page) {
  const top = await page.evaluate(() => window.scrollY);
  await page.locator(".mobile-nav summary").tap();
  await page.locator(".mobile-nav [data-updates]").tap();
  await expect(page.locator(".mobile-nav")).not.toHaveAttribute("open");
  await expect(page.locator("#whats-new")).toBeVisible();
  await expect(page.locator("#whats-new [data-dismiss]")).toBeInViewport();
  expect(await page.evaluate(() => window.scrollY)).toBe(top);
}

test("the first tap still works when the framework is slow to load", async ({ page }) => {
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  await page.route("**/_next/static/**/*.js*", async route => {
    await pending;
    await route.fallback();
  });
  try {
    await page.goto("/", { waitUntil: "commit" });
    await page.locator("#whats-new").waitFor({ state: "attached" });
    await openFromMenu(page);
  } finally {
    release();
  }
  await page.waitForLoadState("load");
  await expect(page.locator("#whats-new")).toBeVisible();
});

test("an already seen release reopens from the menu and footer", async ({ page }) => {
  await page.goto("/");
  const panel = page.locator("#whats-new");
  await expect(panel).toBeVisible({ timeout: 8000 });
  await panel.locator("[data-dismiss]").tap();
  await page.reload();
  await page.waitForFunction(() => typeof document.querySelector("#creator")?.onclose === "function");
  await expect(panel).toBeHidden();
  await openFromMenu(page);
  const pin = panel.locator("a, button:not([data-dismiss])").first();
  await expect(pin).toHaveText("Support the creator");
  await pin.tap();
  await expect(page.locator("#creator")).toBeVisible();
  await page.locator(".dismiss-support").tap();
  await expect(panel).toBeVisible();
  await panel.locator("[data-dismiss]").tap();
  await expect(page.locator(".mobile-nav summary")).toBeFocused();
  await page.locator("footer [data-updates]").tap();
  await expect(panel).toBeVisible();
});

test("a background tab and a scroll event at the top do not consume the reminder", async ({ page }) => {
  await page.clock.install();
  await page.goto("/");
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  const panel = page.locator("#whats-new");
  await page.clock.fastForward(3000);
  await expect(panel).toBeHidden();
  await page.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("scroll"));
  });
  await page.clock.fastForward(3000);
  await expect(panel).toBeVisible();
  await page.reload();
  await page.clock.fastForward(3000);
  await expect(panel).toBeHidden();
});

test("reading or opening another section cancels the reminder", async ({ page }) => {
  await page.clock.install();
  await page.goto("/");
  await page.evaluate(() => window.scrollTo(0, 250));
  await page.waitForFunction(() => window.scrollY > 0);
  await page.clock.fastForward(3000);
  await expect(page.locator("#whats-new")).toBeHidden();
  await page.goto("/learn");
  await page.clock.fastForward(3000);
  await expect(page.locator("#whats-new")).toBeHidden();
  await openFromMenu(page);
});

test("the reminder stays accessible, remembers the choice and resets for a new edition", async ({ page, context }) => {
  await page.clock.install();
  await page.goto("/");
  await page.clock.fastForward(3000);
  const panel = page.locator("#whats-new");
  const checkbox = panel.getByRole("checkbox", { name: "Don’t show again until the next update" });
  const marker = async () => (await context.cookies(site)).find(c => c.name === "ae_updates");
  await expect(checkbox).toBeChecked();
  const version = await panel.getAttribute("data-version");
  expect((await marker()).value).toBe(version);
  const list = panel.locator(".news-entries");
  await list.evaluate(el => { el.scrollTop = el.scrollHeight; });
  await expect(checkbox).toBeInViewport({ ratio: 1 });
  await panel.locator(".news-preference").tap();
  await expect(checkbox).not.toBeChecked();
  expect((await marker()).expires).toBe(-1);
  await page.reload();
  await page.clock.fastForward(3000);
  await expect(panel).toBeHidden();
  await openFromMenu(page);
  await expect(checkbox).not.toBeChecked();
  await expect(panel.locator(".support-pin")).toBeInViewport();
  await checkbox.tap();
  expect((await marker()).expires).toBeGreaterThan(0);
  await page.reload();
  await page.clock.fastForward(3000);
  await expect(panel).toBeHidden();
  await context.clearCookies();
  await page.reload();
  await page.clock.fastForward(3000);
  await expect(panel).toBeHidden();
  expect((await marker()).value).toBe(version);
  await context.addCookies([{ name: "ae_updates", value: "previous-release", url: site }]);
  await page.reload();
  await page.clock.fastForward(3000);
  await expect(panel).toBeHidden();
  expect((await marker()).value).toBe(version);

  // A genuinely new edition changes the page marker, not the visitor's cookies.
  await page.route(site + "/", async route => {
    const response = await route.fetch({ url: source + "/" });
    await route.fulfill({ response, body: (await response.text()).replaceAll(version, "next-release") });
  });
  await page.reload();
  await page.clock.fastForward(3000);
  await expect(panel).toBeVisible();
  await expect(checkbox).toBeChecked();
  expect((await marker()).value).toBe("next-release");
});

test("the mobile menu gives every destination a full tap row, including What's new", async ({ page }) => {
  await page.goto("/research");
  const menu = page.locator(".mobile-nav");
  const toggle = menu.locator("summary");
  for (const [width, height] of [[320, 568], [700, 704], [812, 375]]) {
    await page.setViewportSize({ width, height });
    await toggle.tap();
    const nav = menu.locator("nav");
    await expect(nav.locator('a[aria-current="page"]')).toHaveText("Research");
    await expect(nav.locator("[data-updates]")).toBeInViewport({ ratio: 1 });
    const dimensions = await nav.evaluate(el => [...el.children].map(row => ({
      height: row.getBoundingClientRect().height,
      size: parseFloat(getComputedStyle(row).fontSize),
    })));
    for (const row of dimensions) {
      expect(row.height).toBeGreaterThanOrEqual(48);
      expect(row.size).toBeGreaterThanOrEqual(20);
    }
    await toggle.tap();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await toggle.tap();
  await page.touchscreen.tap(140, 760);
  await expect(menu).not.toHaveAttribute("open");
  await expect(page).toHaveURL(site + "/research");
  await toggle.tap();
  await menu.locator("a").first().focus();
  await page.keyboard.press("Escape");
  await expect(toggle).toBeFocused();
  await expect(menu).not.toHaveAttribute("open");
});
