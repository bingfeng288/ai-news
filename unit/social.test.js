import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  MAX_COMMENT_LENGTH,
  SHARE_CHANNELS,
  makeArticleKey,
  isValidArticleKey,
  parseArticleKey,
  articleKeyFromPath,
  maskAuthor,
  validateCommentBody,
  isAllowedChannel,
  shareUrl,
  applyLikeToggle,
  sortComments,
  formatCommentTime,
  isSchemaMissingError,
} from "../js/modules/social-core.js";

describe("social-core: article identity", () => {
  it("builds and parses the shared <date>/<id> key", () => {
    expect(makeArticleKey("2026-12-29", 0)).toBe("2026-12-29/0");
    expect(parseArticleKey("2026-12-29/12")).toEqual({ date: "2026-12-29", id: 12 });
    expect(isValidArticleKey("2026-12-29/0")).toBe(true);
  });

  it("rejects invalid dates, negative and non-integer ids", () => {
    expect(makeArticleKey("2026-1-2", 0)).toBe("");
    expect(makeArticleKey("2026-12-29", -1)).toBe("");
    expect(makeArticleKey("2026-12-29", "abc")).toBe("");
    expect(makeArticleKey("2026-12-29", 1.5)).toBe("");
    expect(isValidArticleKey("2026-12-29/0/1")).toBe(false);
    expect(parseArticleKey("invalid")).toBeNull();
  });

  it("resolves keys from static article paths", () => {
    expect(articleKeyFromPath("/articles/2026-12-29/0.html")).toBe("2026-12-29/0");
    expect(articleKeyFromPath("/articles/2026-12-29/10.html/")).toBe("2026-12-29/10");
    expect(articleKeyFromPath("/archive/2026-12-29.html")).toBe("");
    expect(articleKeyFromPath("/")).toBe("");
  });
});

describe("social-core: privacy and validation", () => {
  it("masks author identity and never returns a full email", () => {
    expect(maskAuthor("marsclaw@qq.com")).toBe("ma***");
    expect(maskAuthor("a@b.com")).toBe("*");
    expect(maskAuthor("张三")).toBe("张*");
    expect(maskAuthor("")).toBe("***");
    expect(maskAuthor("marsclaw@qq.com")).not.toContain("@");
  });

  it("validates comment length at the exact boundary", () => {
    expect(validateCommentBody("  hi  ")).toEqual({ ok: true, value: "hi", reason: "" });
    expect(validateCommentBody("   ")).toEqual({ ok: false, value: "", reason: "empty" });
    expect(validateCommentBody("x".repeat(MAX_COMMENT_LENGTH)).ok).toBe(true);
    expect(validateCommentBody("x".repeat(MAX_COMMENT_LENGTH + 1))).toEqual({
      ok: false,
      value: "x".repeat(MAX_COMMENT_LENGTH + 1),
      reason: "too_long",
    });
  });
});

describe("social-core: sharing", () => {
  it("accepts only allowlisted channels", () => {
    expect(SHARE_CHANNELS).toContain("copy");
    expect(isAllowedChannel("x")).toBe(true);
    expect(isAllowedChannel("javascript:alert(1)")).toBe(false);
    expect(shareUrl("javascript:alert(1)", "https://example.com")).toBe("");
  });

  it("builds encoded URLs per channel", () => {
    const url = "https://news.one-person-testing.top/articles/2026-12-29/0.html";
    const title = "AI & 新闻";
    expect(shareUrl("copy", url, title)).toBe(url);
    expect(shareUrl("x", url, title)).toContain(encodeURIComponent(title));
    expect(shareUrl("x", url, title)).toContain(encodeURIComponent(url));
    expect(shareUrl("weibo", url, title)).toContain("service.weibo.com/share/share.php");
    expect(shareUrl("linkedin", url, title)).toContain(shareUrl("linkedin", url));
    expect(shareUrl("email", url, title)).toMatch(/^mailto:\?subject=/);
  });
});

describe("social-core: state helpers", () => {
  it("toggles likes optimistically without dropping below zero", () => {
    expect(applyLikeToggle({ liked: false, count: 0 }, true)).toEqual({ liked: true, count: 1 });
    expect(applyLikeToggle({ liked: true, count: 1 }, false)).toEqual({ liked: false, count: 0 });
    expect(applyLikeToggle({ liked: false, count: 0 }, false).count).toBe(0);
  });

  it("sorts comments newest first with stable id tiebreak", () => {
    const rows = [
      { id: "a", created_at: "2026-12-29T01:00:00Z" },
      { id: "b", created_at: "2026-12-29T03:00:00Z" },
      { id: "c", created_at: "2026-12-29T03:00:00Z" },
    ];
    expect(sortComments(rows).map((r) => r.id)).toEqual(["c", "b", "a"]);
  });

  it("formats relative comment timestamps", () => {
    const now = Date.parse("2026-12-29T12:00:00Z");
    expect(formatCommentTime("2026-12-29T11:59:30Z", now).key).toBe("social.justNow");
    expect(formatCommentTime("2026-12-29T11:45:00Z", now)).toMatchObject({ key: "social.minutesAgo", count: 15 });
    expect(formatCommentTime("2026-12-29T09:00:00Z", now)).toMatchObject({ key: "social.hoursAgo", count: 3 });
    expect(formatCommentTime("2026-12-27T12:00:00Z", now)).toMatchObject({ key: "social.daysAgo", count: 2 });
    expect(formatCommentTime("2026-11-01T00:00:00Z", now)).toMatchObject({ key: "", absolute: "2026-11-01" });
    expect(formatCommentTime("not-a-date", now).key).toBe("");
  });

  it("detects uninitialized Supabase schema errors", () => {
    expect(isSchemaMissingError({ code: "PGRST205" })).toBe(true);
    expect(isSchemaMissingError({ status: 404 })).toBe(true);
    expect(isSchemaMissingError({ message: "Could not find the table 'public.comments'" })).toBe(true);
    expect(isSchemaMissingError({ code: "42501", message: "permission denied" })).toBe(false);
    expect(isSchemaMissingError(null)).toBe(false);
  });
});

describe("social configuration contracts", () => {
  it("ships RLS-protected SQL for all three tables and the stats RPC", () => {
    const sql = readFileSync(resolve(process.cwd(), "supabase/social.sql"), "utf8");
    for (const token of [
      "create table if not exists public.comments",
      "create table if not exists public.article_likes",
      "create table if not exists public.article_shares",
      "enable row level security",
      "article_social_stats",
      "auth.uid() = user_id",
    ]) {
      expect(sql).toContain(token);
    }
  });

  it("only selects and inserts columns that exist in public.comments", () => {
    const sql = readFileSync(resolve(process.cwd(), "supabase/social.sql"), "utf8");
    const block = sql.match(/create table if not exists public\.comments \(([\s\S]*?)\n\);/)?.[1] || "";
    const columns = new Set([...block.matchAll(/^ {2}([a-z_]+)\s+/gm)].map((m) => m[1]));
    expect([...columns]).toEqual(["id", "article_key", "user_id", "body", "language", "created_at"]);

    const widget = readFileSync(resolve(process.cwd(), "js/modules/social-widget.js"), "utf8");
    const selects = [...widget.matchAll(/\.from\("comments"\)\.select\("([^"]+)"\)/g)].map((m) =>
      m[1].split(",").map((f) => f.trim())
    );
    expect(selects.length).toBeGreaterThan(0);
    for (const fields of selects) {
      for (const field of fields) expect(columns.has(field)).toBe(true);
    }

    const insertBlock = widget.match(/\.from\("comments"\)\.insert\(\{([\s\S]*?)\n {2}\}\)/)?.[1] || "";
    const insertKeys = [...insertBlock.matchAll(/^\s{4}([a-z_]+):/gm)].map((m) => m[1]);
    expect(insertKeys.length).toBeGreaterThan(0);
    for (const key of insertKeys) expect(columns.has(key)).toBe(true);
  });

  it("ships a public client config without a service_role key", () => {
    const src = readFileSync(resolve(process.cwd(), "js/public-config.js"), "utf8");
    expect(src).toContain("window.__PUBLIC_CONFIG__");
    expect(src).toMatch(/SUPABASE_ANON_KEY: "sb_publishable_/);
    expect(src.toLowerCase()).not.toContain("service_role");
  });
});
