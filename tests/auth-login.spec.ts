import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const AUTH_API = "**/pdocqxcnooowrymhvclb.supabase.co/auth/v1/**";
const REST_API = "**/pdocqxcnooowrymhvclb.supabase.co/rest/v1/**";
const SUPABASE_CDN = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js";
const SUPABASE_UMD = path.resolve(__dirname, "../node_modules/@supabase/supabase-js/dist/umd/supabase.js");

const USER = {
  id: "22222222-2222-4222-8222-222222222222",
  aud: "authenticated",
  role: "authenticated",
  email: "reader@example.com",
  app_metadata: {},
  user_metadata: {},
  created_at: "2026-12-29T00:00:00Z",
};

function sessionBody() {
  const future = Math.floor(Date.now() / 1000) + 3600;
  const b64 = (obj: object) =>
    btoa(JSON.stringify(obj)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
  const accessToken = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({
    sub: USER.id,
    email: USER.email,
    exp: future,
  })}.sig`;
  return {
    access_token: accessToken,
    token_type: "bearer",
    expires_in: 3600,
    expires_at: future,
    refresh_token: "fake-refresh-token",
    user: USER,
  };
}

test.describe("Login responsiveness", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("**/*", (route) => {
      const url = route.request().url();
      if (
        url.startsWith("http://localhost:3456/") ||
        url.includes("pdocqxcnooowrymhvclb.supabase.co") ||
        url === SUPABASE_CDN
      ) {
        return route.continue();
      }
      return route.abort();
    });
    await page.route(SUPABASE_CDN, (route) =>
      route.fulfill({ status: 200, contentType: "application/javascript", body: fs.readFileSync(SUPABASE_UMD, "utf8") })
    );
    await page.route(AUTH_API, async (route) => {
      const url = route.request().url();
      if (url.includes("/token") && url.includes("grant_type=password")) {
        await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(sessionBody()) });
      } else if (url.includes("/token") && url.includes("grant_type=refresh_token")) {
        await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(sessionBody()) });
      } else if (url.includes("/user") || url.includes("/logout")) {
        await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(USER) });
      } else {
        await route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
      }
    });
  });

  test("slow profiles query does not leave the login button stuck on Signing in", async ({ page }) => {
    await page.route(REST_API, async (route) => {
      if (route.request().url().includes("/profiles")) {
        await new Promise((resolve) => setTimeout(resolve, 15000));
        await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(USER) }).catch(() => {});
      } else {
        await route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
      }
    });

    await page.goto("/");
    await page.waitForSelector(".hero-card", { timeout: 10000 });
    await page.locator("#auth-btn").click();
    await page.locator("#auth-email").fill("reader@example.com");
    await page.locator("#auth-password").fill("correct-password");
    await page.locator("#auth-submit-btn").click();

    await expect(page.locator("#auth-modal")).toBeHidden({ timeout: 4000 });
    expect(await page.evaluate(() => window.currentUser?.email)).toBe("reader@example.com");
  });

  test("failing profiles query does not block a successful login", async ({ page }) => {
    await page.route(REST_API, (route) =>
      route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ message: "boom" }) })
    );

    await page.goto("/");
    await page.waitForSelector(".hero-card", { timeout: 10000 });
    await page.locator("#auth-btn").click();
    await page.locator("#auth-email").fill("reader@example.com");
    await page.locator("#auth-password").fill("correct-password");
    await page.locator("#auth-submit-btn").click();

    await expect(page.locator("#auth-modal")).toBeHidden({ timeout: 4000 });
    expect(await page.evaluate(() => window.currentUser?.email)).toBe("reader@example.com");
  });

  test("invalid credentials show an error and restore the submit button", async ({ page }) => {
    await page.route("**/auth/v1/token?grant_type=password**", (route) =>
      route.fulfill({
        status: 400,
        contentType: "application/json",
        body: JSON.stringify({ error: "invalid_grant", error_description: "Invalid login credentials" }),
      })
    );
    await page.route(REST_API, (route) =>
      route.fulfill({ status: 200, contentType: "application/json", body: "{}" })
    );

    await page.goto("/");
    await page.waitForSelector(".hero-card", { timeout: 10000 });
    await page.locator("#auth-btn").click();
    await page.locator("#auth-email").fill("reader@example.com");
    await page.locator("#auth-password").fill("wrong-password");
    await page.locator("#auth-submit-btn").click();

    await expect(page.locator("#auth-error")).toContainText("Invalid email or password");
    await expect(page.locator("#auth-submit-btn")).toHaveText("Sign In");
    await expect(page.locator("#auth-submit-btn")).toBeEnabled();
  });
});
