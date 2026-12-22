#!/usr/bin/env node
/**
 * Website availability, content freshness & SEO/GEO monitor.
 * Zero third-party dependencies (Node 18+ built-in fetch).
 *
 * Env:
 *   SITE_URL          default https://news.one-person-testing.top
 *   MAX_RESPONSE_MS   default 5000
 *   MAX_AGE_HOURS     default 26 (daily 07:30 publish + tolerance)
 *   RESEND_API_KEY    optional, enables email alert
 *   ALERT_EMAIL       optional, comma-separated recipients
 *   ALERT_FROM        optional, default "AI News Monitor <monitor@news.one-person-testing.top>"
 *   REPORT_FILE       optional, write full JSON report
 *   GITHUB_STEP_SUMMARY  optional, append Markdown summary
 *
 * Usage: node scripts/monitor-site.mjs [--json]
 * Exit code 0 = all checks pass, 1 = at least one check failed.
 */

import { appendFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import {
  evaluateHomepage,
  evaluateArticlePage,
  evaluateFreshness,
  shouldRetry,
  summarize,
} from "./lib/monitor.mjs";

const DEFAULT_SITE_URL = "https://news.one-person-testing.top";

function makeResult(name, extra = {}) {
  return { name, pass: true, durationMs: 0, status: null, detail: "", ...extra };
}

async function probeOnce(siteUrl, path, { timeoutMs, userAgent }) {
  const start = Date.now();
  const url = `${siteUrl}${path}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": userAgent, "Cache-Control": "no-cache" },
      redirect: "follow",
    });
    const text = await res.text();
    return { status: res.status, durationMs: Date.now() - start, text, error: null };
  } catch (err) {
    return {
      status: 0,
      durationMs: Date.now() - start,
      text: "",
      error: err.name === "AbortError" ? `timeout >${timeoutMs}ms` : err.message,
    };
  } finally {
    clearTimeout(timer);
  }
}

/** One retry on transient failures only; report cumulative latency for honesty. */
async function probe(siteUrl, path, opts) {
  const first = await probeOnce(siteUrl, path, opts);
  if (!shouldRetry(first)) return first;
  const second = await probeOnce(siteUrl, path, opts);
  return { ...second, durationMs: first.durationMs + second.durationMs, retried: true };
}

/** Run the full monitoring suite against a live site; exported for tests. */
export async function monitorSite({
  siteUrl = process.env.SITE_URL || DEFAULT_SITE_URL,
  timeoutMs = Number(process.env.MAX_RESPONSE_MS || 5000),
  maxAgeHours = Number(process.env.MAX_AGE_HOURS || 26),
  now = new Date(),
  userAgent = "AI-News-Monitor/1.0 (+https://news.one-person-testing.top)",
  expectedCanonical = null,
} = {}) {
  const base = siteUrl.replace(/\/+$/, "");
  const results = [];
  const add = (r) => (results.push(r), r);

  // 1. Homepage
  const home = await probe(base, "/", { timeoutMs, userAgent });
  const homeResult = makeResult("GET /", { status: home.status, durationMs: home.durationMs });
  if (home.error || home.status !== 200) {
    homeResult.pass = false;
    homeResult.detail = home.error || `HTTP ${home.status}`;
  } else if (home.text.length > 8_000_000) {
    homeResult.pass = false;
    homeResult.detail = `payload too large (${home.text.length} bytes)`;
  }
  add(homeResult);

  // 2. Current news JSON + freshness
  const newsProbe = await probe(base, "/data/news.json", { timeoutMs, userAgent });
  let newsData = null;
  const newsResult = makeResult("GET /data/news.json", { status: newsProbe.status, durationMs: newsProbe.durationMs });
  if (newsProbe.error || newsProbe.status !== 200) {
    newsResult.pass = false;
    newsResult.detail = newsProbe.error || `HTTP ${newsProbe.status}`;
  } else {
    try {
      newsData = JSON.parse(newsProbe.text);
      newsResult.detail = `${newsData.articles?.length || 0} articles, date=${newsData.featured?.date}`;
    } catch (err) {
      newsResult.pass = false;
      newsResult.detail = `invalid JSON: ${err.message}`;
    }
  }
  add(newsResult);

  if (newsData) {
    const fresh = evaluateFreshness(newsData, { now, maxAgeHours });
    add(makeResult("content freshness", { pass: fresh.pass, detail: fresh.detail }));

    if (home.status === 200) {
      const seo = evaluateHomepage(home.text, {
        expectedTitle: newsData.featured?.en?.title,
        expectedDate: newsData.featured?.date,
        siteUrl: expectedCanonical || base,
      });
      for (const c of seo.checks) {
        add(makeResult(`SEO: ${c.name}`, { pass: c.pass, detail: c.detail }));
      }
    }

    const date = newsData.featured?.date;
    const firstId = newsData.featured?.id ?? 0;
    if (date) {
      const articlePath = `/articles/${date}/${firstId}.html`;
      const article = await probe(base, articlePath, { timeoutMs, userAgent });
      const articleResult = makeResult(`GET ${articlePath}`, { status: article.status, durationMs: article.durationMs });
      if (article.error || article.status !== 200) {
        articleResult.pass = false;
        articleResult.detail = article.error || `HTTP ${article.status}`;
      } else {
        const checks = evaluateArticlePage(article.text).checks;
        for (const c of checks) add(makeResult(`article: ${c.name}`, { pass: c.pass, detail: c.detail }));
      }
      add(articleResult);

      const archive = await probe(base, `/archive/${date}.html`, { timeoutMs, userAgent });
      const archiveResult = makeResult(`GET /archive/${date}.html`, { status: archive.status, durationMs: archive.durationMs });
      if (archive.error || archive.status !== 200 || !archive.text.includes(`/${date}/${firstId}.html`)) {
        archiveResult.pass = false;
        archiveResult.detail = archive.error || `HTTP ${archive.status} or missing article link`;
      }
      add(archiveResult);
    }
  }

  // 3. Static SEO/GEO endpoints
  const endpoints = [
    { path: "/robots.txt", mustInclude: "Sitemap:" },
    { path: "/sitemap.xml", mustInclude: "<urlset" },
    { path: "/feed.xml", mustInclude: "<rss" },
    { path: "/llms.txt", mustInclude: "# AI News" },
    { path: "/llms-full.txt", mustInclude: "Full Article Index" },
    { path: "/og-default.svg", mustInclude: "<svg" },
  ];
  for (const ep of endpoints) {
    const p = await probe(base, ep.path, { timeoutMs, userAgent });
    const r = makeResult(`GET ${ep.path}`, { status: p.status, durationMs: p.durationMs });
    if (p.error || p.status !== 200 || !p.text.includes(ep.mustInclude)) {
      r.pass = false;
      r.detail = p.error || `HTTP ${p.status} or missing "${ep.mustInclude}"`;
    } else {
      r.detail = `${p.text.length} bytes`;
    }
    add(r);
  }

  const summary = summarize(results);
  return {
    checkedAt: now.toISOString(),
    siteUrl: base,
    ...summary,
    results,
  };
}

/** Send an alert email through Resend's REST API (no npm dependency). */
export async function sendAlert(report, { apiKey, to, from = "AI News Monitor <monitor@news.one-person-testing.top>" }) {
  if (!apiKey || !to) return { sent: false, reason: "RESEND_API_KEY or ALERT_EMAIL not configured" };
  const failed = report.results.filter((r) => !r.pass);
  const body = [
    `<h2>AI News 网站监控告警</h2>`,
    `<p>站点：${report.siteUrl}<br/>时间：${report.checkedAt}<br/>失败 ${report.failed}/${report.total} 项</p>`,
    "<ul>",
    ...failed.map((r) => `<li><b>${r.name}</b> — ${r.detail || "check failed"}</li>`),
    "</ul>",
    `<p>查看 GitHub Actions 运行日志获取完整响应详情。</p>`,
  ].join("");
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to: to.split(",").map((s) => s.trim()).filter(Boolean),
      subject: `[AI News] 监控异常：${report.failed} 项检查失败`,
      html: body,
    }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`Resend ${response.status}: ${data.message || "unknown"}`);
  return { sent: true, id: data.id };
}

function renderSummaryMarkdown(report) {
  const rows = report.results.map((r) =>
    `| ${r.pass ? "✅" : "❌"} | ${r.name} | ${r.status ?? "—"} | ${r.durationMs}ms | ${String(r.detail || "").replace(/\|/g, "\\|").slice(0, 140)} |`
  );
  return [
    `## 网站监控报告 — ${report.checkedAt}`,
    "",
    `站点：${report.siteUrl} · 通过 **${report.passed}/${report.total}** · 失败 **${report.failed}**`,
    "",
    "| 结果 | 检查项 | HTTP | 耗时 | 详情 |",
    "| --- | --- | --- | --- | --- |",
    ...rows,
    "",
  ].join("\n");
}

export async function main() {
  const report = await monitorSite({
    expectedCanonical: process.env.EXPECTED_CANONICAL || null,
  });
  const md = renderSummaryMarkdown(report);
  console.log(`[monitor] ${report.siteUrl} pass=${report.passed}/${report.total} failed=${report.failed}`);
  for (const r of report.results.filter((x) => !x.pass)) {
    console.error(`[monitor] FAIL ${r.name}: ${r.detail || "check failed"}`);
  }

  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + "\n", "utf8");
  }
  if (process.env.REPORT_FILE) {
    const file = resolve(process.env.REPORT_FILE);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(report, null, 2) + "\n", "utf8");
  }
  if (!report.pass) {
    try {
      const alert = await sendAlert(report, {
        apiKey: process.env.RESEND_API_KEY,
        to: process.env.ALERT_EMAIL,
        from: process.env.ALERT_FROM,
      });
      console.log(`[monitor] alert: ${alert.sent ? `sent ${alert.id}` : alert.reason}`);
    } catch (err) {
      console.error(`[monitor] alert failed: ${err.message}`);
    }
    process.exitCode = 1;
  }
  return report;
}

if (process.argv[1] && process.argv[1].endsWith("monitor-site.mjs")) {
  main().catch((err) => {
    console.error("[monitor] fatal:", err);
    process.exit(1);
  });
}
