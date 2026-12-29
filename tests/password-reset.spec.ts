import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const AUTH_API = "**/pdocqxcnooowrymhvclb.supabase.co/auth/v1/**";
const REST_API = "**/pdocqxcnooowrymhvclb.supabase.co/rest/v1/**";
const SUPABASE_CDN = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js";
const SUPABASE_UMD = path.resolve(__dirname, "../node_modules/@supabase/supabase-js/dist/umd/supabase.js");

/** Seed a valid-format Supabase recovery session so updateUser() sends a real PUT. */
async function seedRecoverySession(page: import("@playwright/test").Page) {
  await page.addInitScript(() => {
    const future = Math.floor(Date.now() / 1000) + 3600;
    const b64 = (obj: object) =>
      btoa(JSON.stringify(obj)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
    const jwt = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({
      sub: "22222222-2222-4222-8222-222222222222",
      email: "reader@example.com",
      exp: future,
    })}.sig`;
    localStorage.setItem(
      "sb-pdocqxcnooowrymhvclb-auth-token",
      JSON.stringify({
        access_token: jwt,
        refresh_token: "fake-refresh-token",
        expires_at: future,
        token_type: "bearer",
        user: {
          id: "22222222-2222-4222-8222-222222222222",
          aud: "authenticated",
          role: "authenticated",
          email: "reader@example.com",
          app_metadata: {},
          user_metadata: {},
          created_at: "2026-12-29T00:00:00Z",
        },
      })
    );
  });
}

async function openRecoveryModal(page: import("@playwright/test").Page) {
  await page.goto("/");
  await page.waitForSelector(".hero-card", { timeout: 10000 });
  await page.evaluate(() => window.__onPasswordRecovery?.());
  await expect(page.locator("#auth-modal")).toBeVisible();
}

async function openLoginModal(page: import("@playwright/test").Page) {
  await page.goto("/");
  await page.waitForSelector(".hero-card", { timeout: 10000 });
  await page.locator("#auth-btn").click();
  await expect(page.locator("#auth-modal")).toBeVisible();
}

test.describe("Password recovery", () => {
  test.beforeEach(async ({ page }) => {
    // These tests cover auth flows only; block unrelated external origins to avoid CDN stalls.
    // Specific routes registered below take precedence over this catch-all.
    await page.route("**/*", (route) => {
      const url = route.request().url();
      if (url.startsWith("http://localhost:3456/") ||
          url.includes("pdocqxcnooowrymhvclb.supabase.co") ||
          url === SUPABASE_CDN) {
        return route.continue();
      }
      return route.abort();
    });
    // Serve the SDK from local node_modules so password recovery tests never depend on jsDelivr reachability.
    await page.route(SUPABASE_CDN, (route) =>
      route.fulfill({ status: 200, contentType: "application/javascript", body: fs.readFileSync(SUPABASE_UMD, "utf8") })
    );
    await page.route(REST_API, (route) =>
      route.fulfill({ status: 200, contentType: "application/json", body: "{}" })
    );
    await page.route(AUTH_API, async (route) => {
      const url = route.request().url();
      if (url.includes("/recover")) {
        await route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
      } else if (url.includes("/user") && route.request().method() === "PUT") {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            id: "22222222-2222-4222-8222-222222222222",
            aud: "authenticated",
            role: "authenticated",
            email: "reader@example.com",
            app_metadata: {},
            user_metadata: {},
            created_at: "2026-12-29T00:00:00Z",
          }),
        });
      } else if (url.includes("/logout")) {
        await route.fulfill({ status: 204, body: "" });
      } else {
        await route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
      }
    });
  });

  test("login modal exposes forgot password link and switches to reset mode", async ({ page }) => {
    await openLoginModal(page);
    await expect(page.locator("#auth-forgot-link")).toBeVisible();
    await expect(page.locator("#auth-forgot-link")).toHaveText("Forgot password?");

    await page.locator("#auth-email").fill("reader@example.com");
    await page.locator("#auth-forgot-link").click();

    await expect(page.locator("#auth-modal-title")).toHaveText("Reset Password");
    await expect(page.locator("#auth-submit-btn")).toHaveText("Send Reset Link");
    await expect(page.locator("#auth-hint")).toBeVisible();
    await expect(page.locator("#auth-password-field")).toBeHidden();
    await expect(page.locator("#auth-confirm-field")).toBeHidden();
    await expect(page.locator("#auth-forgot-row")).toBeHidden();
    await expect(page.locator("#auth-email")).toHaveValue("reader@example.com");
  });

  test("submitting reset email calls recover endpoint and shows neutral confirmation", async ({ page }) => {
    const requests: { url: string; body: string }[] = [];
    await page.route("**/auth/v1/recover**", async (route) => {
      requests.push({ url: route.request().url(), body: route.request().postData() || "" });
      await route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
    });

    await openLoginModal(page);
    await page.locator("#auth-forgot-link").click();
    await page.locator("#auth-email").fill("reader@example.com");
    await page.locator("#auth-submit-btn").click();

    await expect(page.locator("#auth-success")).toContainText("If an account exists");
    expect(requests).toHaveLength(1);
    expect(requests[0].body).toContain("reader@example.com");
    // supabase-js passes redirectTo as a `redirect_to` query parameter.
    expect(requests[0].url).toContain("redirect_to=http%3A%2F%2Flocalhost%3A3456%2F");
  });

  test("reset mode returns to login keeping the email address", async ({ page }) => {
    await openLoginModal(page);
    await page.locator("#auth-email").fill("reader@example.com");
    await page.locator("#auth-forgot-link").click();
    await page.locator("#auth-switch-link").click();

    await expect(page.locator("#auth-modal-title")).toHaveText("Sign In");
    await expect(page.locator("#auth-password-field")).toBeVisible();
    await expect(page.locator("#auth-email")).toHaveValue("reader@example.com");
  });

  test("password recovery strings update when toggling language", async ({ page }) => {
    await openLoginModal(page);
    await page.locator("#auth-forgot-link").click();
    await expect(page.locator("#auth-modal-title")).toHaveText("Reset Password");

    // The modal overlay covers the navbar; invoke the language toggle directly
    // to exercise the i18n re-render hook for the open modal.
    await page.evaluate(() => document.getElementById("lang-toggle")?.click());
    await expect(page.locator("#auth-modal-title")).toHaveText("重置密码");
    await expect(page.locator("#auth-submit-btn")).toHaveText("发送重置链接");
    await expect(page.locator("#auth-hint")).toContainText("输入注册邮箱");
    await expect(page.locator("#auth-switch-link")).toHaveText("返回登录");
  });

  test("PASSWORD_RECOVERY opens the set-new-password form", async ({ page }) => {
    await openLoginModal(page);
    await page.evaluate(() => window.__onPasswordRecovery?.("reader@example.com"));

    await expect(page.locator("#auth-modal-title")).toHaveText("Set New Password");
    await expect(page.locator("#auth-password-label")).toHaveText("New Password");
    await expect(page.locator("#auth-confirm-field")).toBeVisible();
    await expect(page.locator("#auth-switch-row")).toBeHidden();
    await expect(page.locator("#auth-forgot-row")).toBeHidden();
    await expect(page.locator("#auth-email")).toHaveValue("reader@example.com");
    await expect(page.locator("#auth-email")).toHaveAttribute("readonly", "");
  });

  test("recovery session email is prefilled in the set-new-password form", async ({ page }) => {
    await seedRecoverySession(page);
    await openRecoveryModal(page);

    await expect(page.locator("#auth-modal-title")).toHaveText("Set New Password");
    await expect(page.locator("#auth-email")).toHaveValue("reader@example.com", { timeout: 15000 });
    await expect(page.locator("#auth-email")).toHaveAttribute("readonly", "");
  });

  test("rejects short or mismatched new passwords before calling the API", async ({ page }) => {
    let updateCalls = 0;
    await seedRecoverySession(page);
    await page.route("**/auth/v1/user**", async (route) => {
      if (route.request().method() === "PUT") updateCalls++;
      await route.continue();
    });

    await openRecoveryModal(page);
    // Let the custom JS validator handle short passwords instead of native HTML constraint UI.
    await page.evaluate(() => { (document.getElementById("auth-form") as HTMLFormElement).noValidate = true; });

    await page.locator("#auth-password").fill("123");
    await page.locator("#auth-confirm-password").fill("123");
    await page.locator("#auth-submit-btn").click();
    await expect(page.locator("#auth-error")).toContainText("at least 6 characters");

    await page.locator("#auth-password").fill("newpassword123");
    await page.locator("#auth-confirm-password").fill("different123");
    await page.locator("#auth-submit-btn").click();
    await expect(page.locator("#auth-error")).toContainText("do not match");

    expect(updateCalls).toBe(0);
  });

  test("updating password calls updateUser and returns to login with confirmation", async ({ page }) => {
    const bodies: string[] = [];
    await seedRecoverySession(page);
    await page.route("**/auth/v1/user**", async (route) => {
      if (route.request().method() === "PUT") {
        bodies.push(route.request().postData() || "");
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            id: "22222222-2222-4222-8222-222222222222",
            email: "reader@example.com",
            app_metadata: {},
            user_metadata: {},
            created_at: "2026-12-29T00:00:00Z",
          }),
        });
      } else {
        await route.continue();
      }
    });

    await openRecoveryModal(page);
    await page.locator("#auth-password").fill("newpassword123");
    await page.locator("#auth-confirm-password").fill("newpassword123");
    await page.locator("#auth-submit-btn").click();

    await expect(page.locator("#auth-modal-title")).toHaveText("Sign In");
    await expect(page.locator("#auth-success")).toContainText("Password updated");
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toContain("newpassword123");
  });

  test("email recovery callback opens the new-password form and strips URL tokens", async ({ page }) => {
    const user = {
      id: "22222222-2222-4222-8222-222222222222",
      aud: "authenticated",
      role: "authenticated",
      email: "reader@example.com",
      app_metadata: {},
      user_metadata: {},
      created_at: "2026-12-29T00:00:00Z",
    };
    const future = Math.floor(Date.now() / 1000) + 3600;
    const b64 = (obj: object) =>
      btoa(JSON.stringify(obj)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
    const accessToken = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({
      sub: user.id,
      email: user.email,
      exp: future,
    })}.sig`;

    await page.route("**/auth/v1/user**", async (route) => {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(user) });
    });
    await page.route("**/auth/v1/token**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          access_token: accessToken,
          token_type: "bearer",
          expires_in: 3600,
          expires_at: future,
          refresh_token: "fake-refresh-token",
          user,
        }),
      });
    });

    await page.goto(
      `/#access_token=${accessToken}&refresh_token=fake-refresh&type=recovery&expires_in=3600&token_type=bearer`
    );

    await expect(page.locator("#auth-modal-title")).toHaveText("Set New Password", { timeout: 10000 });
    await expect(page.locator("#auth-email")).toHaveValue("reader@example.com");
    await expect(page.locator("#auth-email")).toHaveAttribute("readonly", "");
    expect(page.url()).not.toContain("access_token");
    expect(page.url()).not.toContain("type=recovery");
  });

  test("expired recovery link opens reset modal with actionable error and cleans URL", async ({ page }) => {
    await page.goto(
      "/#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired&sb="
    );

    await expect(page.locator("#auth-modal-title")).toHaveText("Reset Password", { timeout: 10000 });
    await expect(page.locator("#auth-error")).toContainText("expired");
    await expect(page.locator("#auth-email")).toBeEditable();
    await expect(page.locator("#auth-submit-btn")).toHaveText("Send Reset Link");
    expect(page.url()).not.toContain("otp_expired");
    expect(page.url()).not.toContain("error=access_denied");
  });

  test("expired recovery link shows localized error in Chinese", async ({ page }) => {
    await page.goto(
      "/?lang=zh#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired&sb="
    );

    await expect(page.locator("#auth-modal-title")).toHaveText("重置密码", { timeout: 10000 });
    await expect(page.locator("#auth-error")).toContainText("重置链接已过期");
    await expect(page.locator("#auth-submit-btn")).toHaveText("发送重置链接");
  });

  test("rate-limited reset request shows an actionable error in the red error slot", async ({ page }) => {
    await page.route("**/auth/v1/recover**", (route) =>
      route.fulfill({
        status: 429,
        contentType: "application/json",
        body: JSON.stringify({
          error: "over_email_send_rate_limit",
          error_description: "Email rate limit exceeded",
        }),
      })
    );

    await openLoginModal(page);
    await page.locator("#auth-forgot-link").click();
    await page.locator("#auth-email").fill("reader@example.com");
    await page.locator("#auth-submit-btn").click();

    await expect(page.locator("#auth-error")).toContainText("Too many reset requests");
    await expect(page.locator("#auth-success")).toBeHidden();
    await expect(page.locator("#auth-error")).not.toContainText("Invalid email or password");
    await expect(page.locator("#auth-submit-btn")).toHaveText("Send Reset Link");
  });

  test("failed reset request shows a localized error in Chinese", async ({ page }) => {
    await page.route("**/auth/v1/recover**", (route) =>
      route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ msg: "Service unavailable" }) })
    );

    await page.goto("/?lang=zh");
    await page.waitForSelector(".hero-card", { timeout: 10000 });
    await page.locator("#auth-btn").click();
    await page.locator("#auth-forgot-link").click();
    await page.locator("#auth-email").fill("reader@example.com");
    await page.locator("#auth-submit-btn").click();

    await expect(page.locator("#auth-error")).toContainText("重置链接发送失败");
    await expect(page.locator("#auth-success")).toBeHidden();
  });
});
