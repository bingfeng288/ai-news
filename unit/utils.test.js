import { describe, it, expect } from "vitest";
import {
  findArticle,
  filterArticlesByDate,
  isValidEditionDate,
  buildEditionUrl,
  estimateReadTime,
  formatRelativeTime,
} from "../js/utils.js";

// ===== Test Data =====
const mockArticle1 = {
  id: 1,
  date: "2026-07-26",
  category: "llm",
  image: "img1.jpg",
  publishedAt: "2026-07-26T07:30:00+08:00",
  en: { title: "Article 1", excerpt: "Excerpt 1", content: "Content 1" },
  zh: { title: "文章1", excerpt: "摘要1", content: "内容1" },
};

const mockArticle2 = {
  id: 2,
  date: "2026-07-26",
  category: "cv",
  image: "img2.jpg",
  publishedAt: "2026-07-26T07:30:00+08:00",
  en: { title: "Article 2", excerpt: "Excerpt 2", content: "Content 2" },
  zh: { title: "文章2", excerpt: "摘要2", content: "内容2" },
};

const mockArticle3 = {
  id: 3,
  date: "2026-07-25",
  category: "llm",
  image: "img3.jpg",
  publishedAt: "2026-07-25T07:30:00+08:00",
  en: { title: "Article 3", excerpt: "Excerpt 3", content: "Content 3" },
  zh: { title: "文章3", excerpt: "摘要3", content: "内容3" },
};

const mockFeatured = {
  id: 100,
  date: "2026-07-26",
  category: "research",
  image: "featured.jpg",
  publishedAt: "2026-07-26T07:30:00+08:00",
  en: { title: "Featured", excerpt: "Featured excerpt", content: "Featured content" },
  zh: { title: "头条", excerpt: "头条摘要", content: "头条内容" },
};

const mockNewsData = {
  featured: mockFeatured,
  articles: [mockArticle1, mockArticle2, mockArticle3],
};

// ===== findArticle =====
describe("findArticle", () => {
  it("returns null when newsData is null", () => {
    expect(findArticle(1, null)).toBeNull();
  });

  it("returns the featured article when id matches", () => {
    const result = findArticle(100, mockNewsData);
    expect(result).toBe(mockFeatured);
  });

  it("returns an article from the articles array when id matches", () => {
    const result = findArticle(2, mockNewsData);
    expect(result).toBe(mockArticle2);
  });

  it("returns null when id does not match any article", () => {
    const result = findArticle(999, mockNewsData);
    expect(result).toBeNull();
  });

  it("returns null when newsData has no articles and id does not match featured", () => {
    const data = { featured: mockFeatured };
    const result = findArticle(5, data);
    expect(result).toBeNull();
  });

  it("returns null when newsData has no featured and no matching article", () => {
    const data = { articles: [mockArticle1] };
    const result = findArticle(999, data);
    expect(result).toBeNull();
  });

  it("finds the first article in the array", () => {
    const result = findArticle(1, mockNewsData);
    expect(result).toBe(mockArticle1);
  });

  it("returns null for empty articles array", () => {
    const data = { featured: mockFeatured, articles: [] };
    const result = findArticle(1, data);
    expect(result).toBeNull();
  });
});

// ===== filterArticlesByDate =====
describe("filterArticlesByDate", () => {
  it("returns empty array for non-array input", () => {
    expect(filterArticlesByDate(null, "2026-07-26")).toEqual([]);
    expect(filterArticlesByDate(undefined, "2026-07-26")).toEqual([]);
    expect(filterArticlesByDate("not-array", "2026-07-26")).toEqual([]);
  });

  it("returns all articles when date is null", () => {
    const result = filterArticlesByDate([mockArticle1, mockArticle3], null);
    expect(result).toEqual([mockArticle1, mockArticle3]);
  });

  it("returns all articles when date is empty string", () => {
    const result = filterArticlesByDate([mockArticle1, mockArticle3], "");
    expect(result).toEqual([mockArticle1, mockArticle3]);
  });

  it("filters articles matching the given date", () => {
    const result = filterArticlesByDate(
      [mockArticle1, mockArticle2, mockArticle3],
      "2026-07-26"
    );
    expect(result).toEqual([mockArticle1, mockArticle2]);
  });

  it("returns empty array when no articles match the date", () => {
    const result = filterArticlesByDate(
      [mockArticle1, mockArticle2],
      "2026-01-01"
    );
    expect(result).toEqual([]);
  });

  it("returns a new array (does not mutate original)", () => {
    const original = [mockArticle1, mockArticle3];
    const result = filterArticlesByDate(original, null);
    expect(result).not.toBe(original);
    expect(result).toEqual(original);
  });

  it("handles empty articles array", () => {
    const result = filterArticlesByDate([], "2026-07-26");
    expect(result).toEqual([]);
  });
});

// ===== isValidEditionDate =====
describe("isValidEditionDate", () => {
  it("returns true for a valid date string", () => {
    expect(isValidEditionDate("2026-07-26")).toBe(true);
    expect(isValidEditionDate("2024-01-01")).toBe(true);
    expect(isValidEditionDate("2000-12-31")).toBe(true);
  });

  it("returns false for null or undefined", () => {
    expect(isValidEditionDate(null)).toBe(false);
    expect(isValidEditionDate(undefined)).toBe(false);
  });

  it("returns false for non-string input", () => {
    expect(isValidEditionDate(20260726)).toBe(false);
    expect(isValidEditionDate({})).toBe(false);
  });

  it("returns false for wrong format", () => {
    expect(isValidEditionDate("2026/07/26")).toBe(false);
    expect(isValidEditionDate("26-07-2026")).toBe(false);
    expect(isValidEditionDate("2026-7-26")).toBe(false);
    expect(isValidEditionDate("not-a-date")).toBe(false);
    expect(isValidEditionDate("")).toBe(false);
  });

  it("returns false for invalid calendar dates", () => {
    expect(isValidEditionDate("2026-02-30")).toBe(false);
    expect(isValidEditionDate("2026-13-01")).toBe(false);
    expect(isValidEditionDate("2026-00-15")).toBe(false);
  });

  it("handles leap year correctly", () => {
    expect(isValidEditionDate("2024-02-29")).toBe(true);
    expect(isValidEditionDate("2023-02-29")).toBe(false);
  });
});

// ===== buildEditionUrl =====
describe("buildEditionUrl", () => {
  it("builds correct archive URL for a date string", () => {
    expect(buildEditionUrl("2026-07-26")).toBe("data/archive/2026-07-26.json");
  });

  it("builds correct URL for different dates", () => {
    expect(buildEditionUrl("2024-01-01")).toBe("data/archive/2024-01-01.json");
  });

  it("returns string with data/archive prefix", () => {
    const url = buildEditionUrl("2026-06-15");
    expect(url.startsWith("data/archive/")).toBe(true);
    expect(url.endsWith(".json")).toBe(true);
  });
});

import { escapeHtml, localized, buildContentHtml, filterArticlesByCategory } from "../js/utils.js";

describe("escapeHtml / localized", () => {
  it("escapes HTML metacharacters", () => {
    expect(escapeHtml(`<a href="x">&'`)).toBe("&lt;a href=&quot;x&quot;&gt;&amp;&#39;");
    expect(escapeHtml(null)).toBe("");
  });
  it("falls back to en then empty", () => {
    expect(localized({ en: { title: "Hi" } }, "zh").title).toBe("Hi");
    expect(localized(null, "en")).toEqual({ title: "", excerpt: "", content: "" });
  });
});

describe("buildContentHtml", () => {
  it("groups consecutive bullets in one <ul> and escapes", () => {
    const html = buildContentHtml("Intro **bold**\n- one\n- <script>\nPara\n1. first\n2. second");
    expect(html).toContain("<p>Intro <strong>bold</strong></p>");
    expect(html).toContain("<ul><li>one</li><li>&lt;script&gt;</li></ul>");
    expect(html).toContain("<ul><li>first</li><li>second</li></ul>");
    expect(html.match(/<ul>/g)).toHaveLength(2);
  });
  it("returns empty for empty input", () => expect(buildContentHtml("")).toBe(""));
});

describe("filterArticlesByCategory", () => {
  const arts = [{ id: 1, category: "llm" }, { id: 2, category: "cv" }];
  it("filters and returns all when no category", () => {
    expect(filterArticlesByCategory(arts, "llm")).toHaveLength(1);
    expect(filterArticlesByCategory(arts, null)).toHaveLength(2);
    expect(filterArticlesByCategory("nope", "llm")).toEqual([]);
  });
});

describe("estimateReadTime", () => {
  it("returns at least 1 minute for empty or invalid content", () => {
    expect(estimateReadTime("")).toBe(1);
    expect(estimateReadTime(null)).toBe(1);
    expect(estimateReadTime(undefined)).toBe(1);
  });

  it("computes CJK minutes at 350 chars/min", () => {
    expect(estimateReadTime("字".repeat(350))).toBe(1);
    expect(estimateReadTime("字".repeat(351))).toBe(2);
    expect(estimateReadTime("字".repeat(700))).toBe(2);
  });

  it("computes English minutes at 220 words/min", () => {
    const words = Array(220).fill("word").join(" ");
    expect(estimateReadTime(words)).toBe(1);
    expect(estimateReadTime(words + " word")).toBe(2);
  });

  it("counts CJK and Latin together and ignores markdown syntax", () => {
    // 标题(2字) + 正文(173字) = 175 CJK; 110 English words => 175/350 + 110/220 = 1.0
    const md = "**标题**\n- " + "字".repeat(173) + "\n1. " + Array(110).fill("word").join(" ");
    expect(estimateReadTime(md)).toBe(1);
    // slight overflow -> 2 min
    expect(estimateReadTime(md + " 字")).toBe(2);
  });

  it("reflects different length of zh vs en body for the same article", () => {
    const article = {
      zh: { content: "人工智能模型发布并开放接口，开发者可立即接入。" },
      en: { content: Array(300).fill("model").join(" ") },
    };
    expect(estimateReadTime(article.zh.content)).toBeLessThan(
      estimateReadTime(article.en.content)
    );
  });
});

describe("formatRelativeTime", () => {
  const now = new Date("2026-12-22T12:00:00+08:00");
  const ago = (ms) => new Date(now.getTime() - ms).toISOString();
  const MIN = 60_000, HOUR = 3_600_000, DAY = 86_400_000;

  it("returns null for missing or invalid timestamps", () => {
    expect(formatRelativeTime(null, now)).toBeNull();
    expect(formatRelativeTime(undefined, now)).toBeNull();
    expect(formatRelativeTime("not-a-date", now)).toBeNull();
  });

  it("returns justNow for future or sub-minute timestamps", () => {
    expect(formatRelativeTime(new Date(now.getTime() + HOUR).toISOString(), now)).toEqual({ key: "time.justNow" });
    expect(formatRelativeTime(ago(30_000), now)).toEqual({ key: "time.justNow" });
  });

  it("switches boundaries at 60 min / 24 h / 30 d", () => {
    expect(formatRelativeTime(ago(59 * MIN), now)).toEqual({ key: "time.minutesAgo", count: 59 });
    expect(formatRelativeTime(ago(60 * MIN), now)).toEqual({ key: "time.hoursAgo", count: 1 });
    expect(formatRelativeTime(ago(23 * HOUR), now)).toEqual({ key: "time.hoursAgo", count: 23 });
    expect(formatRelativeTime(ago(24 * HOUR), now)).toEqual({ key: "time.daysAgo", count: 1 });
    expect(formatRelativeTime(ago(29 * DAY), now)).toEqual({ key: "time.daysAgo", count: 29 });
    expect(formatRelativeTime(ago(30 * DAY), now)).toMatchObject({ key: "time.absoluteDate" });
  });

  it("returns absolute YYYY-MM-DD date beyond 30 days", () => {
    expect(formatRelativeTime(ago(40 * DAY), now)).toEqual({
      key: "time.absoluteDate",
      absolute: "2026-11-12",
    });
  });
});
