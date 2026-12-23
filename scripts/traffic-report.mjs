#!/usr/bin/env node
/**
 * Website traffic monitoring: GA4 Data API report + collector health checks.
 * Zero third-party dependencies (Node 18+ built-in crypto and fetch).
 *
 * Env (optional, enables real traffic numbers):
 *   GA4_PROPERTY_ID     numeric GA4 property ID
 *   GA4_CLIENT_EMAIL    Google Cloud service account email (GA4 Viewer)
 *   GA4_PRIVATE_KEY     service account PEM private key (literal \n allowed)
 *
 * Usage:
 *   node scripts/traffic-report.mjs [--days 7] [--html path] [--json] [--check]
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import {
  loadTrafficConfig,
  fetchGa4AccessToken,
  fetchGa4Traffic,
  evaluateCollectorHealth,
  detectTrafficAnomalies,
  renderTrafficHtml,
} from "./lib/traffic.mjs";

const DEFAULT_SITE_URL = "https://news.one-person-testing.top";
const DEFAULT_TIMEOUT_MS = 10000;

function isoDate(date) {
  return date.toISOString().slice(0, 10);
}

function dateRange(days, now = new Date()) {
  // End at yesterday to avoid false alarms from an incomplete current day.
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 1));
  const start = new Date(end.getTime() - (Math.max(1, days) - 1) * 86400000);
  return { startDate: isoDate(start), endDate: isoDate(end) };
}

async function probe(url, { timeoutMs = DEFAULT_TIMEOUT_MS, fetchImpl = fetch } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, {
      signal: controller.signal,
      headers: { "Cache-Control": "no-cache", "User-Agent": "AI-News-Traffic-Monitor/1.0" },
      redirect: "follow",
    });
    return { status: res.status, text: await res.text(), error: null };
  } catch (err) {
    return {
      status: 0,
      text: "",
      error: err.name === "AbortError" ? `timeout >${timeoutMs}ms` : err.message,
    };
  } finally {
    clearTimeout(timer);
  }
}

/** Build the full traffic report; exported for tests and programmatic use. */
export async function runTrafficReport({
  siteUrl = process.env.SITE_URL || DEFAULT_SITE_URL,
  days = Number(process.env.TRAFFIC_DAYS || 7),
  now = new Date(),
  config = loadTrafficConfig(),
  fetchImpl = fetch,
} = {}) {
  const base = siteUrl.replace(/\/+$/, "");
  const { startDate, endDate } = dateRange(days, now);
  const generatedAt = now.toISOString();

  // Discover the latest article path from the live news JSON.
  const news = await probe(`${base}/data/news.json`, { fetchImpl });
  let articlePath = "/";
  try {
    const parsed = JSON.parse(news.text);
    if (parsed?.featured?.date) articlePath = `/articles/${parsed.featured.date}/${parsed.featured?.id ?? 0}.html`;
  } catch {
    // fall back to homepage
  }

  const [home, article, container, clarity, cloudflare] = await Promise.all([
    probe(`${base}/`, { fetchImpl }),
    probe(`${base}${articlePath}`, { fetchImpl }),
    probe(`https://www.googletagmanager.com/gtm.js?id=${config.gtmContainerId}`, { fetchImpl }),
    probe(`https://www.clarity.ms/tag/${config.clarityProjectId}`, { fetchImpl }),
    probe("https://static.cloudflareinsights.com/beacon.min.js", { fetchImpl }),
  ]);

  const health = evaluateCollectorHealth({
    homeHtml: home.text,
    articleHtml: article.text,
    containerJs: container.text,
    gtmStatus: container.status,
    clarityStatus: clarity.status,
    cloudflareStatus: cloudflare.status,
  }, config);

  let mode = "health";
  let traffic = null;
  let alerts = [];

  if (config.hasGa4Credentials) {
    try {
      const accessToken = await fetchGa4AccessToken(config, { fetchImpl });
      traffic = await fetchGa4Traffic({
        propertyId: config.ga4PropertyId,
        accessToken,
        startDate,
        endDate,
        fetchImpl,
      });
      mode = "ga4";
      alerts = detectTrafficAnomalies(traffic, {
        minDailyPageViews: config.minDailyPageViews,
        dropRatio: config.dropRatio,
      });
    } catch (err) {
      alerts = [{ level: "error", message: `GA4 数据拉取失败：${err.message}` }];
    }
  }

  const html = renderTrafficHtml({ mode, generatedAt, config, traffic, health, alerts });
  return {
    mode,
    generatedAt,
    siteUrl: base,
    startDate,
    endDate,
    config: {
      gtmContainerId: config.gtmContainerId,
      ga4MeasurementId: config.ga4MeasurementId,
      clarityProjectId: config.clarityProjectId,
      cloudflareAnalytics: config.cloudflareToken ? "enabled" : "disabled",
      ga4PropertyId: config.ga4PropertyId || "(未配置)",
    },
    health,
    traffic,
    alerts,
    pass: health.pass && !alerts.some((a) => a.level === "error"),
    html,
  };
}

export function main(argv = process.argv.slice(2)) {
  let days = Number(process.env.TRAFFIC_DAYS || 7);
  let htmlPath = "";
  let jsonOutput = false;
  let checkOnly = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--days" && argv[i + 1]) days = Number(argv[++i]);
    else if (argv[i] === "--html" && argv[i + 1]) htmlPath = argv[++i];
    else if (argv[i] === "--json") jsonOutput = true;
    else if (argv[i] === "--check") checkOnly = true;
    else if (argv[i] === "--help" || argv[i] === "-h") {
      console.log("Usage: node scripts/traffic-report.mjs [--days 7] [--html path] [--json] [--check]");
      process.exit(0);
    }
  }
  return runTrafficReport({ days }).then((report) => {
    if (!checkOnly) {
      const target = htmlPath
        ? resolve(htmlPath)
        : resolve(`traffic-reports/traffic-${report.generatedAt.slice(0, 10)}.html`);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, report.html, "utf8");
      console.log(`[traffic] mode=${report.mode} health=${report.health.checks.filter((c) => c.pass).length}/${report.health.checks.length} report=${target}`);
      if (report.traffic) {
        console.log(`[traffic] ${report.startDate}..${report.endDate} PV=${report.traffic.totals.screenPageViews} UV=${report.traffic.totals.activeUsers} sessions=${report.traffic.totals.sessions}`);
      }
      for (const a of report.alerts) console.log(`[traffic] ${a.level.toUpperCase()}: ${a.message}`);
    } else {
      console.log(`[traffic] check: mode=${report.mode} pass=${report.pass} health=${report.health.checks.filter((c) => c.pass).length}/${report.health.checks.length}`);
      for (const c of report.health.checks.filter((x) => !x.pass)) console.error(`[traffic] FAIL ${c.name}: ${c.detail}`);
      for (const a of report.alerts) console.error(`[traffic] ${a.level.toUpperCase()}: ${a.message}`);
    }
    if (jsonOutput) {
      const rest = { ...report };
      delete rest.html;
      console.log(JSON.stringify(rest, null, 2));
    }
    if (!report.pass) process.exitCode = 1;
    return report;
  });
}

if (process.argv[1] && process.argv[1].endsWith("traffic-report.mjs")) {
  main().catch((err) => {
    console.error("[traffic] fatal:", err);
    process.exit(1);
  });
}
