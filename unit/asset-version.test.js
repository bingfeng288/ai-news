import { describe, it, expect } from "vitest";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { computeAssetVersion, versionAssetUrl } from "../scripts/lib/asset-version.mjs";
import { renderArticlePage } from "../scripts/lib/site-gen.mjs";
import { buildSite } from "../scripts/build-site.mjs";

function fixtureRoot() {
  const root = mkdtempSync(join(tmpdir(), "ai-news-assets-"));
  mkdirSync(join(root, "js", "modules"), { recursive: true });
  writeFileSync(join(root, "js", "i18n.js"), "window.translations={};");
  writeFileSync(join(root, "js", "modules", "auth-ui.js"), "export const ok = true;");
  return root;
}

describe("asset version stamping", () => {
  it("changes whenever any js file changes", () => {
    const root = fixtureRoot();
    try {
      const v1 = computeAssetVersion(root);
      expect(v1).toMatch(/^[a-f0-9]{8}$/);
      expect(computeAssetVersion(root)).toBe(v1);
      writeFileSync(join(root, "js", "i18n.js"), "window.translations={zh:{}};");
      const v2 = computeAssetVersion(root);
      expect(v2).not.toBe(v1);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("appends version idempotently and preserves other query params", () => {
    expect(versionAssetUrl("js/i18n.js", "abcdef12")).toBe("js/i18n.js?v=abcdef12");
    expect(versionAssetUrl("js/i18n.js?v=old1234", "abcdef12")).toBe("js/i18n.js?v=abcdef12");
    expect(versionAssetUrl("js/i18n.js?lang=zh&v=old1234", "abcdef12")).toBe("js/i18n.js?lang=zh&v=abcdef12");
    expect(versionAssetUrl("js/i18n.js", "")).toBe("js/i18n.js");
  });

  it("stamps all local scripts on static article pages", () => {
    const article = {
      id: "3",
      date: "2026-12-22",
      category: "llm",
      image: "https://example.org/img.jpg",
      publishedAt: "2026-12-22T11:11:37+08:00",
      en: { title: "Title", excerpt: "Excerpt", content: ["Body"] },
      zh: { title: "标题", excerpt: "摘要", content: ["正文"] },
    };
    const html = renderArticlePage(article, { siteUrl: "https://example.org", assetVersion: "1234abcd" });
    expect(html).toContain('src="https://example.org/js/public-config.js?v=1234abcd"');
    expect(html).toContain('src="https://example.org/js/i18n.js?v=1234abcd"');
    expect(html).toContain('src="https://example.org/js/modules/social-widget.js?v=1234abcd"');
    expect(html).toContain("supabase.min.js");
  });

  it("exposes a stable version stamp from buildSite", () => {
    const a = buildSite({ checkOnly: true });
    const b = buildSite({ checkOnly: true });
    expect(a.assetVersion).toMatch(/^[a-f0-9]{8}$/);
    expect(a.assetVersion).toBe(b.assetVersion);
  });

  it("refreshes existing version stamps in index.html after js changes", () => {
    const { assetVersion } = buildSite({ checkOnly: true });
    const html = readFileSync(resolve(process.cwd(), "index.html"), "utf8");
    const srcs = [...html.matchAll(/<script\b[^>]*\ssrc="(js\/[^"]+\.js[^"]*)"/g)].map((m) => m[1]);
    expect(srcs.length).toBeGreaterThanOrEqual(5);
    for (const src of srcs) {
      expect(src).toContain(`?v=${assetVersion}`);
    }
  });
});
