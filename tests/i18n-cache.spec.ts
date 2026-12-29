import { test, expect } from "@playwright/test";

test.describe("i18n cache safety", () => {
  test("renders localized forgot-password label instead of a raw translation key", async ({ page }) => {
    await page.goto("/?lang=zh");
    await page.waitForSelector(".hero-card", { timeout: 10000 });
    await page.locator("#auth-btn").click();
    await expect(page.locator("#auth-modal")).toBeVisible();
    await expect(page.locator("#auth-forgot-link")).toHaveText("忘记密码？");
    expect(await page.locator("#auth-forgot-link").textContent()).not.toContain("auth.");

    // The modal overlay covers the navbar; dispatch the DOM click to exercise the i18n hook.
    await page.evaluate(() => document.getElementById("lang-toggle")?.click());
    await expect(page.locator("#auth-forgot-link")).toHaveText("Forgot password?");
  });

  test("falls back to English when a Chinese key is missing from a stale dictionary", async ({ page }) => {
    await page.goto("/?lang=zh");
    await page.waitForSelector(".hero-card", { timeout: 10000 });
    await page.evaluate(() => {
      if (window.translations?.zh?.auth) delete window.translations.zh.auth.forgotPassword;
    });
    await page.locator("#auth-btn").click();
    await expect(page.locator("#auth-modal")).toBeVisible();
    await expect(page.locator("#auth-forgot-link")).toHaveText("Forgot password?");
    expect(await page.locator("#auth-forgot-link").textContent()).not.toContain("auth.");
  });

  test("stamps all local scripts with one atomic asset version", async ({ page }) => {
    await page.goto("/");
    const versions = await page.evaluate(() =>
      [...document.querySelectorAll('script[src^="js/"]')].map((el) => {
        const src = el.getAttribute("src") || "";
        return src.match(/\?v=([a-f0-9]{8})$/)?.[1] || "";
      })
    );
    expect(versions.length).toBeGreaterThanOrEqual(5);
    expect(versions.every((v) => /^[a-f0-9]{8}$/.test(v))).toBe(true);
    expect(new Set(versions).size).toBe(1);
  });

  test("syncs document lang attribute with the active language", async ({ page }) => {
    await page.goto("/?lang=zh");
    await page.waitForSelector(".hero-card", { timeout: 10000 });
    await expect(page.locator("html")).toHaveAttribute("lang", "zh");
    await expect(page.locator("#lang-toggle")).toHaveText("EN");

    await page.locator("#lang-toggle").click();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator("#lang-toggle")).toHaveText("中文");
    await expect(page.locator(".footer-about")).toContainText("AI News is your trusted source");
  });

  test("loads every local script without a 404", async ({ page }) => {
    const failed: string[] = [];
    page.on("response", (res) => {
      if (res.status() >= 400 && new URL(res.url()).pathname.startsWith("/js/")) {
        failed.push(`${res.status()} ${res.url()}`);
      }
    });
    await page.goto("/");
    await page.waitForSelector(".hero-card", { timeout: 10000 });
    expect(failed).toEqual([]);
  });
});
