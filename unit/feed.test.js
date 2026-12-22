import { describe, it, expect } from "vitest";
import {
  decodeEntities,
  stripTags,
  readTag,
  parseRssItem,
  parseAtomEntry,
  parseFeed,
  normalizeUrl,
  normalizeTitle,
  deduplicateEntries,
  inferCategory,
  hasAiKeyword,
  scoreCandidate,
  buildCandidate,
} from "../scripts/lib/feed.mjs";

const KEYWORDS = {
  ai: ["ai", "artificial intelligence", "人工智能"],
  llm: ["llm", "claude", "大模型"],
  robotics: ["robot", "机器人"],
  ethics: ["safety", "安全"],
};

const RSS = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>Test</title>
  <item>
    <title><![CDATA[Anthropic Releases <b>Claude</b> &amp; Safety Update &#8217;26]]></title>
    <link>https://example.com/post/1?utm_source=rss</link>
    <description><![CDATA[<p>AI &amp; LLM safety test</p>]]></description>
    <pubDate>Tue, 22 Dec 2026 03:00:00 GMT</pubDate>
    <guid>post-1</guid>
    <category>AI</category>
  </item>
</channel></rss>`;

const ATOM = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <entry>
    <title type="html">Robot &amp; AI &quot;demo&quot;</title>
    <link rel="alternate" href="https://example.com/atom/2"/>
    <link rel="self" href="https://example.com/feed.xml"/>
    <summary>Embodied robot research</summary>
    <published>2026-12-22T02:00:00Z</published>
    <id>urn:uuid:2</id>
    <category term="robotics"/>
  </entry>
</feed>`;

describe("decodeEntities / stripTags / readTag", () => {
  it("decodes named, decimal and hex entities plus CDATA", () => {
    expect(decodeEntities("<![CDATA[A &amp; B &#8217; &#x201C;ok&#x201D;]]>"))
      .toBe("A & B ’ “ok”");
  });
  it("strips HTML tags and collapses whitespace", () => {
    expect(stripTags("<p>Hello\n  <strong>world</strong></p>")).toBe("Hello world");
  });
  it("reads a CDATA tag content", () => {
    expect(readTag("<title><![CDATA[Hi <b>there</b>]]></title>", "title")).toBe("Hi there");
  });
  it("returns empty string for missing tag", () => {
    expect(readTag("<title>A</title>", "description")).toBe("");
  });
});

describe("parseFeed", () => {
  it("parses RSS items with CDATA, entities and categories", () => {
    const items = parseFeed(RSS, { id: "test", name: "Test", lang: "en", weight: 9 });
    expect(items).toHaveLength(1);
    expect(items[0].title).toBe("Anthropic Releases Claude & Safety Update ’26");
    expect(items[0].link).toBe("https://example.com/post/1?utm_source=rss");
    expect(items[0].summary).toBe("AI & LLM safety test");
    expect(items[0].tags).toEqual(["AI"]);
    expect(items[0].sourceWeight).toBe(9);
  });
  it("parses Atom entries using rel=alternate link", () => {
    const items = parseFeed(ATOM, { id: "atom", name: "Atom" });
    expect(items).toHaveLength(1);
    expect(items[0].link).toBe("https://example.com/atom/2");
    expect(items[0].title).toBe('Robot & AI "demo"');
    expect(items[0].tags).toEqual(["robotics"]);
    expect(items[0].dateStr).toBe("2026-12-22T02:00:00Z");
  });
  it("returns [] for empty or non-feed markup", () => {
    expect(parseFeed("")).toEqual([]);
    expect(parseFeed("<html><body>not a feed</body></html>")).toEqual([]);
  });
  it("skips entries missing title or link", () => {
    expect(parseFeed("<rss><item><title>Only title</title></item></rss>")).toEqual([]);
  });
  it("exposes parseRssItem and parseAtomEntry directly", () => {
    const rssItem = parseRssItem(RSS.match(/<item>([\s\S]*?)<\/item>/)[1]);
    expect(rssItem.guid).toBe("post-1");
    const atomEntry = parseAtomEntry(ATOM.match(/<entry>([\s\S]*?)<\/entry>/)[1]);
    expect(atomEntry.guid).toBe("urn:uuid:2");
  });
});

describe("normalizeUrl / normalizeTitle / deduplicateEntries", () => {
  it("strips tracking params, trailing slash and hash", () => {
    expect(normalizeUrl("https://Example.COM/a/b/?utm_source=x&b=2#top"))
      .toBe("https://example.com/a/b?b=2");
  });
  it("normalizes punctuation and case in headlines", () => {
    expect(normalizeTitle("GPT-6: A New Era!")).toBe("gpt 6 a new era");
  });
  it("drops URL and headline duplicates", () => {
    const a = { link: "https://ex.com/p?utm_medium=rss", title: "AI News!" };
    const b = { link: "https://ex.com/p", title: "Completely different" };
    const c = { link: "https://other.com/x", title: "ai news" };
    const d = { link: "https://other.com/y", title: "Robot arrives" };
    expect(deduplicateEntries([a, b, c, d])).toHaveLength(2);
  });
});

describe("inferCategory / hasAiKeyword / scoreCandidate / buildCandidate", () => {
  it("infers category by keyword hits", () => {
    expect(inferCategory("New robot and embodied AI model", "research", KEYWORDS)).toBe("robotics");
    expect(inferCategory("Generic headline", "research", KEYWORDS)).toBe("research");
  });
  it("detects AI relevance including Chinese", () => {
    expect(hasAiKeyword("人工智能大模型发布", KEYWORDS)).toBe(true);
    expect(hasAiKeyword("今日天气晴朗", KEYWORDS)).toBe(false);
  });
  it("scores fresh official items higher than old low-weight items", () => {
    const now = new Date("2026-12-22T12:00:00Z");
    const fresh = { title: "AI safety", summary: "x".repeat(100), dateStr: "2026-12-22T11:00:00Z", sourceWeight: 10 };
    const stale = { title: "Legacy note", summary: "", dateStr: "2026-01-01T00:00:00Z", sourceWeight: 2 };
    expect(scoreCandidate(fresh, now, KEYWORDS)).toBeGreaterThan(scoreCandidate(stale, now, KEYWORDS));
  });
  it("builds a candidate and handles invalid dates safely", () => {
    const parsed = parseFeed(RSS, { id: "test", name: "Test", lang: "en", weight: 9 })[0];
    const c = buildCandidate(parsed, new Date("2026-12-22T12:00:00Z"), KEYWORDS);
    expect(c.date).toBe("2026-12-22");
    expect(c.category).toBe("llm");
    expect(c.publishedAt).toMatch(/^2026-12-22T03:00:00/);
    const bad = buildCandidate({ ...parsed, dateStr: "not-a-date" }, new Date(), KEYWORDS);
    expect(bad.publishedAt).toBeNull();
    expect(bad.date).toBeNull();
  });
});
