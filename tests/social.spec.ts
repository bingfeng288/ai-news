import { test, expect } from "@playwright/test";

const SOCIAL_API = "**/pdocqxcnooowrymhvclb.supabase.co/rest/v1/**";

async function openArticle(page: import("@playwright/test").Page) {
  await page.goto("/");
  await page.waitForSelector(".hero-card", { timeout: 10000 });
  await page.locator(".hero-card").click();
  await page.waitForSelector(".social-bar", { timeout: 5000 });
}

test.describe("Social features: comments, likes and shares", () => {
  test.beforeEach(async ({ page }) => {
    await page.route(SOCIAL_API, async (route) => {
      const url = route.request().url();
      if (url.includes("article_social_stats")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify([{ article_key: "2026-12-29/0", likes: 3, comments: 1, shares: 2 }]),
        });
      } else if (url.includes("/comments")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify([
            {
              id: "11111111-1111-4111-8111-111111111111",
              article_key: "2026-12-29/0",
              user_id: "22222222-2222-4222-8222-222222222222",
              body: "Great coverage of embodied AI <script>alert(1)</script>",
              created_at: "2026-12-29T10:00:00Z",
            },
          ]),
        });
      } else {
        await route.fulfill({ status: 200, contentType: "application/json", body: "[]" });
      }
    });
  });

  test("renders social bar, counts and escaped comments on detail page", async ({ page }) => {
    const commentQueries: string[] = [];
    page.on("request", (r) => {
      if (r.url().includes("/rest/v1/comments?")) commentQueries.push(r.url());
    });
    await openArticle(page);
    await expect(page.locator('.social-bar [data-social-count="likes"]').first()).toHaveText("3");
    await expect(page.locator('.social-bar [data-social-count="shares"]').first()).toHaveText("2");
    await expect(page.locator("#social-comment-list .social-comment")).toHaveCount(1);
    await expect(page.locator(".social-author")).toHaveText("22***");
    await expect(page.locator(".social-author")).not.toContainText("@");
    await expect(page.locator(".social-comment-text")).toContainText("<script>alert(1)</script>");
    await expect(page.locator("#social-notice")).toBeHidden();
    expect(await page.locator("#social-comment-list script").count()).toBe(0);
    // Regression: comments.author_email does not exist in supabase/social.sql (PostgreSQL 42703).
    expect(commentQueries.length).toBeGreaterThan(0);
    for (const url of commentQueries) expect(url).not.toContain("author_email");
  });

  test("share menu exposes channels and does not break hash routing", async ({ page }) => {
    await openArticle(page);
    await page.locator('[data-social-action="toggle-share"]').click();
    await expect(page.locator("#social-share-menu")).toBeVisible();
    await expect(page.locator('[data-social-action="share"][data-channel="copy"]')).toBeVisible();
    await expect(page.locator('[data-social-action="share"][data-channel="x"]')).toBeVisible();

    await page.locator('[data-social-action="scroll-comments"]').click();
    expect(page.url()).toContain("#/article/");
    await expect(page.locator("#social-comments")).toBeVisible();
  });

  test("comment button stays on article and anonymous submit prompts sign-in", async ({ page }) => {
    await openArticle(page);
    await page.locator("#social-comment-input").fill("Test comment");
    await page.locator("[data-social-submit]").click();
    await expect(page.locator("#auth-modal")).toBeVisible();
    expect(page.url()).toContain("#/article/");
  });

  test("degrades gracefully when Supabase social tables are not initialized", async ({ page }) => {
    await page.unroute(SOCIAL_API);
    await page.route(SOCIAL_API, async (route) => {
      await route.fulfill({
        status: 404,
        contentType: "application/json",
        body: JSON.stringify({ code: "PGRST205", message: "Could not find the table 'public.comments' in the schema cache" }),
      });
    });
    await openArticle(page);
    await expect(page.locator("#social-notice")).toContainText("supabase/social.sql");
    await expect(page.locator(".social-bar")).toBeVisible();
  });
});
