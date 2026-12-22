import { test, expect } from "@playwright/test";

test.describe("Design System v2 Features", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await page.waitForSelector("#site-search", { timeout: 10000 });
  });

  test("search filters the news grid", async ({ page }) => {
    const cards = page.locator(".news-card");
    const before = await cards.count();
    const title = (await cards.first().locator(".card-title").textContent()) || "";
    const keyword = title.trim().split(/\s+/)[0];
    expect(keyword.length).toBeGreaterThan(2);

    await page.locator("#site-search").fill(keyword);
    await page.waitForTimeout(300);

    const after = await cards.count();
    expect(after).toBeGreaterThan(0);
    expect(after).toBeLessThanOrEqual(before);
  });

  test("category chip filters cards and updates status", async ({ page }) => {
    const chip = page.locator('.filter-chip[data-category]:not([data-category=""])').first();
    await chip.click();
    await page.waitForTimeout(200);
    expect(await chip.getAttribute("aria-pressed")).toBe("true");
    expect(await page.locator(".news-card").count()).toBeGreaterThan(0);
    await expect(page.locator("#toolbar-status")).toContainText("Showing");
  });

  test("bookmark persists and appears in history", async ({ page }) => {
    await page.locator(".news-card .bookmark-btn").first().click();
    const stored = await page.evaluate(() => {
      const raw = localStorage.getItem("ai-news-bookmarks");
      return raw ? JSON.parse(raw) : [];
    });
    expect(stored).toHaveLength(1);
    expect(stored[0]).toHaveProperty("id");

    await page.evaluate(() => {
      window.location.hash = "#/history";
    });
    await page.waitForSelector(".history-page", { timeout: 5000 });
    expect(await page.locator(".history-card").count()).toBeGreaterThan(0);
  });

  test("reader font scale changes and persists", async ({ page }) => {
    await page.locator(".hero-card").click();
    await page.waitForSelector(".reader-tools", { timeout: 5000 });
    const before = await page.evaluate(() =>
      document.documentElement.style.getPropertyValue("--reader-scale")
    );
    await page.locator('[data-font-step="0.1"]').click();
    const after = await page.evaluate(() =>
      document.documentElement.style.getPropertyValue("--reader-scale")
    );
    expect(Number(after)).toBeGreaterThan(Number(before || 1));
    const saved = await page.evaluate(() => localStorage.getItem("ai-news-font-scale"));
    expect(Number(saved)).toBe(Number(after));
  });

  test("reading progress advances when scrolling an article", async ({ page }) => {
    await page.locator(".hero-card").click();
    await page.waitForSelector(".detail-content", { timeout: 5000 });
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(400);
    const width = await page
      .locator("#reading-progress")
      .evaluate((el) => (el as HTMLElement).style.width);
    expect(parseFloat(width)).toBeGreaterThan(0);
  });
});
