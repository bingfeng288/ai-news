#!/usr/bin/env node
/**
 * AI News feed crawler.
 *
 * Reads scripts/sources.json, fetches public RSS/Atom feeds concurrently,
 * parses/deduplicates/ranks items and writes data/candidates/YYYY-MM-DD.json
 * for the daily 07:30 editorial automation.
 *
 * Usage:
 *   node scripts/crawl-news.mjs [--date YYYY-MM-DD] [--limit 40] [--dry-run]
 *   node scripts/crawl-news.mjs --fixture tests/fixtures/feeds.json --no-network
 *
 * Exit codes: 0 = completed (even with partial source failures), 1 = fatal config/IO error.
 */

import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  parseFeed,
  deduplicateEntries,
  buildCandidate,
  hasAiKeyword,
} from "./lib/feed.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export function parseArgs(argv = []) {
  const opts = {
    date: localDate(new Date()),
    limit: 40,
    out: null,
    dryRun: false,
    fixture: null,
    noNetwork: false,
    strictDate: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--dry-run") opts.dryRun = true;
    else if (a === "--no-network") opts.noNetwork = true;
    else if (a === "--strict-date") opts.strictDate = true;
    else if (a === "--date" && argv[i + 1]) opts.date = argv[++i];
    else if (a === "--limit" && argv[i + 1]) opts.limit = Math.max(1, Number(argv[++i]) || 40);
    else if (a === "--out" && argv[i + 1]) opts.out = argv[++i];
    else if (a === "--fixture" && argv[i + 1]) opts.fixture = argv[++i];
    else if (a === "--help" || a === "-h") {
      console.log("Usage: node scripts/crawl-news.mjs [--date YYYY-MM-DD] [--limit N] [--out PATH] [--dry-run] [--fixture FILE] [--no-network] [--strict-date]");
      process.exit(0);
    }
  }
  return opts;
}

function localDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Fetch a single feed with timeout; returns { ok, xml, status, error }. */
async function fetchFeed(url, { timeoutMs, userAgent }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": userAgent,
        Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml, */*",
      },
    });
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    const xml = await res.text();
    return { ok: true, xml, status: res.status };
  } catch (err) {
    return { ok: false, error: err.name === "AbortError" ? "timeout" : err.message };
  } finally {
    clearTimeout(timer);
  }
}

/** Run sources with a fixed concurrency pool. */
async function mapWithConcurrency(items, limit, worker) {
  const results = new Array(items.length);
  let next = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const idx = next++;
      results[idx] = await worker(items[idx], idx);
    }
  });
  await Promise.all(runners);
  return results;
}

/** Main crawl routine — exported for tests. */
export async function crawl({ config, options = {}, now = new Date() }) {
  const keywordMap = config.keywords || {};
  const sources = config.sources || [];
  const rawPairs = [];
  const sourceReport = [];

  if (options.noNetwork && options.fixture) {
    const fixture = JSON.parse(readFileSync(options.fixture, "utf8"));
    const entries = Array.isArray(fixture) ? fixture : [fixture];
    for (const item of entries) {
      const source = sources.find((s) => s.id === item.sourceId) || { id: item.sourceId, name: item.sourceId, lang: "en", weight: 5 };
      rawPairs.push(...parseFeed(item.xml, source).map((entry) => ({ entry, source })));
      sourceReport.push({ id: source.id, name: source.name, status: "fixture", items: parseFeed(item.xml, source).length });
    }
  } else {
    const fetched = await mapWithConcurrency(
      sources,
      config.maxConcurrency || 4,
      async (source) => ({ source, result: await fetchFeed(source.url, {
        timeoutMs: config.timeoutMs || 8000,
        userAgent: config.userAgent || "AI-News-Crawler/1.0",
      }) })
    );
    for (const { source, result } of fetched) {
      if (!result.ok) {
        sourceReport.push({ id: source.id, name: source.name, status: "failed", error: result.error });
        continue;
      }
      const parsed = parseFeed(result.xml, source);
      rawPairs.push(...parsed.map((entry) => ({ entry, source })));
      sourceReport.push({ id: source.id, name: source.name, status: "ok", items: parsed.length });
    }
  }

  const candidates = [];
  for (const { entry, source } of rawPairs) {
    const text = `${entry.title} ${entry.summary} ${(entry.tags || []).join(" ")}`;
    if (source.requireKeywords && !hasAiKeyword(text, keywordMap)) continue;
    candidates.push(buildCandidate(entry, now, keywordMap));
  }

  let unique = deduplicateEntries(candidates);
  if (options.strictDate && options.date) {
    unique = unique.filter((c) => c.date === options.date);
  }
  unique.sort((a, b) => b.score - a.score || String(b.publishedAt).localeCompare(String(a.publishedAt)));
  unique = unique.slice(0, options.limit || 40);

  return {
    generatedAt: now.toISOString(),
    date: options.date || localDate(now),
    sources: {
      total: sourceReport.length,
      ok: sourceReport.filter((s) => s.status === "ok" || s.status === "fixture").length,
      failed: sourceReport.filter((s) => s.status === "failed").length,
      detail: sourceReport,
    },
    candidateCount: unique.length,
    candidates: unique,
  };
}

export async function main(argv = process.argv.slice(2)) {
  const options = parseArgs(argv);
  const config = JSON.parse(readFileSync(join(ROOT, "scripts", "sources.json"), "utf8"));
  const result = await crawl({ config, options });

  const out = options.out
    ? resolve(options.out)
    : join(ROOT, "data", "candidates", `${result.date}.json`);

  if (!options.dryRun) {
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, JSON.stringify(result, null, 2) + "\n", "utf8");
  }

  console.log(`[crawl] date=${result.date} sources=${result.sources.ok}/${result.sources.total} candidates=${result.candidateCount}`);
  for (const s of result.sources.detail.filter((x) => x.status === "failed")) {
    console.warn(`[crawl] failed source: ${s.id} (${s.error})`);
  }
  console.log(options.dryRun ? `[crawl] dry-run, nothing written` : `[crawl] wrote ${existsSync(out) ? out : "(missing)"}`);
  if (result.candidates[0]) {
    console.log(`[crawl] top: ${result.candidates[0].score} ${result.candidates[0].title}`);
  }
  return result;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error("[crawl] fatal:", err);
    process.exit(1);
  });
}
