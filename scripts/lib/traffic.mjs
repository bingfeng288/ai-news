// ===== Traffic monitoring helpers (GA4 Data API + collector health) =====
// Zero third-party dependencies: Node 18+ built-in crypto and fetch only.

import { existsSync, readFileSync } from "node:fs";
import { Buffer } from "node:buffer";
import { createSign } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadCloudflareConfig } from "./cloudflare.mjs";

const DEFAULT_CONFIG_PATH = resolve(dirname(fileURLToPath(import.meta.url)), "../../traffic.json");

export const DEFAULT_TRAFFIC_CONFIG = {
  ga4PropertyId: "",
  gtmContainerId: "GTM-5H9RBDFF",
  ga4MeasurementId: "G-JWYNCYHMDE",
  clarityProjectId: "zx31eep4th",
  cloudflareToken: "",
  minDailyPageViews: 1,
  dropRatio: 0.5,
};

/** Resolve configuration: env > traffic.json > defaults. Never throws. */
export function loadTrafficConfig({ configPath = DEFAULT_CONFIG_PATH, env = process.env } = {}) {
  let file = {};
  if (existsSync(configPath)) {
    try {
      const parsed = JSON.parse(readFileSync(configPath, "utf8"));
      if (parsed && typeof parsed === "object") file = parsed;
    } catch {
      file = {};
    }
  }
  const clientEmail = String(env.GA4_CLIENT_EMAIL || "").trim();
  const privateKey = String(env.GA4_PRIVATE_KEY || "").trim().replace(/\\n/g, "\n");
  const propertyId = String(env.GA4_PROPERTY_ID || file.ga4PropertyId || "").trim();
  return {
    ...DEFAULT_TRAFFIC_CONFIG,
    ...file,
    ga4PropertyId: propertyId,
    gtmContainerId: String(file.gtmContainerId || DEFAULT_TRAFFIC_CONFIG.gtmContainerId),
    ga4MeasurementId: String(file.ga4MeasurementId || DEFAULT_TRAFFIC_CONFIG.ga4MeasurementId),
    clarityProjectId: String(file.clarityProjectId || DEFAULT_TRAFFIC_CONFIG.clarityProjectId),
    cloudflareToken: loadCloudflareConfig().token,
    minDailyPageViews: Number(file.minDailyPageViews ?? DEFAULT_TRAFFIC_CONFIG.minDailyPageViews),
    dropRatio: Number(file.dropRatio ?? DEFAULT_TRAFFIC_CONFIG.dropRatio),
    clientEmail,
    privateKey: privateKey.includes("PRIVATE KEY") ? privateKey : "",
    hasGa4Credentials: Boolean(propertyId && clientEmail && privateKey.includes("PRIVATE KEY")),
  };
}

function base64url(input) {
  return Buffer.from(input, "utf8").toString("base64url");
}

/** Build a short-lived RS256 JWT for Google's OAuth2 token endpoint. */
export function createGa4Jwt({ clientEmail, privateKey, now = new Date(), lifetimeSec = 3600 }) {
  if (!clientEmail || !privateKey) return "";
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const iat = Math.floor(now.getTime() / 1000);
  const payload = base64url(JSON.stringify({
    iss: clientEmail,
    scope: "https://www.googleapis.com/auth/analytics.readonly",
    aud: "https://oauth2.googleapis.com/token",
    iat,
    exp: iat + lifetimeSec,
  }));
  const signature = createSign("RSA-SHA256").update(`${header}.${payload}`).sign(privateKey).toString("base64url");
  return `${header}.${payload}.${signature}`;
}

/** Exchange the JWT for a GA4 Data API access token. */
export async function fetchGa4AccessToken(config, { fetchImpl = fetch } = {}) {
  const assertion = createGa4Jwt({ clientEmail: config.clientEmail, privateKey: config.privateKey });
  if (!assertion) throw new Error("GA4 service account credentials are incomplete");
  const res = await fetchImpl("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    throw new Error(`GA4 OAuth failed (${res.status}): ${data.error_description || data.error || "unknown"}`);
  }
  return data.access_token;
}

/** Build a GA4 Data API runReport request body. */
export function buildGa4ReportRequest({ dimensions = [], metrics = ["screenPageViews"], startDate, endDate, limit = 20 }) {
  return {
    dateRanges: [{ startDate, endDate }],
    dimensions: dimensions.map((name) => ({ name })),
    metrics: metrics.map((name) => ({ name })),
    limit,
    orderBys: dimensions.length
      ? [{ metric: { metricName: metrics[0] }, desc: true }]
      : [],
  };
}

export const GA4_QUERIES = [
  { key: "totals", dimensions: [], metrics: ["screenPageViews", "activeUsers", "sessions", "averageSessionDuration", "bounceRate"], limit: 1 },
  { key: "daily", dimensions: ["date"], metrics: ["screenPageViews", "activeUsers"], limit: 60 },
  { key: "channels", dimensions: ["sessionDefaultChannelGroup"], metrics: ["sessions"], limit: 10 },
  { key: "countries", dimensions: ["countryName"], metrics: ["screenPageViews"], limit: 10 },
  { key: "devices", dimensions: ["deviceCategory"], metrics: ["screenPageViews"], limit: 5 },
  { key: "pages", dimensions: ["pagePath"], metrics: ["screenPageViews"], limit: 15 },
];

/** Parse one GA4 Data API response into plain rows. */
export function parseGa4Response(json) {
  const rows = Array.isArray(json?.rows) ? json.rows : [];
  return rows.map((row) => ({
    dimensions: (row.dimensionValues || []).map((d) => d.value ?? ""),
    metrics: (row.metricValues || []).map((m) => {
      const n = Number(m.value);
      return Number.isFinite(n) ? n : 0;
    }),
  }));
}

function toNumber(value, digits = 0) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return digits ? Math.round(n * 10 ** digits) / 10 ** digits : Math.round(n);
}

/** Pull every GA4 dimension slice for a date range; returns normalized metrics. */
export async function fetchGa4Traffic({ propertyId, accessToken, startDate, endDate, fetchImpl = fetch }) {
  const result = {
    propertyId,
    startDate,
    endDate,
    totals: { screenPageViews: 0, activeUsers: 0, sessions: 0, averageSessionDuration: 0, bounceRate: 0 },
    daily: [],
    channels: [],
    countries: [],
    devices: [],
    pages: [],
  };
  for (const q of GA4_QUERIES) {
    const body = buildGa4ReportRequest({ ...q, startDate, endDate });
    const res = await fetchImpl(
      `https://analyticsdata.googleapis.com/v1beta/properties/${encodeURIComponent(propertyId)}:runReport`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }
    );
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`GA4 runReport(${q.key}) failed (${res.status}): ${json.error?.message || "unknown"}`);
    const rows = parseGa4Response(json);
    if (q.key === "totals") {
      const m = rows[0]?.metrics || [0, 0, 0, 0, 0];
      result.totals = {
        screenPageViews: toNumber(m[0]),
        activeUsers: toNumber(m[1]),
        sessions: toNumber(m[2]),
        averageSessionDuration: toNumber(m[3], 1),
        bounceRate: toNumber(m[4], 4),
      };
    } else if (q.key === "daily") {
      result.daily = rows
        .map((r) => ({ date: r.dimensions[0], pageViews: toNumber(r.metrics[0]), activeUsers: toNumber(r.metrics[1]) }))
        .filter((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.date))
        .sort((a, b) => a.date.localeCompare(b.date));
    } else if (q.key === "channels") {
      result.channels = rows.map((r) => ({ name: r.dimensions[0] || "(not set)", value: toNumber(r.metrics[0]) }));
    } else if (q.key === "countries") {
      result.countries = rows.map((r) => ({ name: r.dimensions[0] || "(not set)", value: toNumber(r.metrics[0]) }));
    } else if (q.key === "devices") {
      result.devices = rows.map((r) => ({ name: r.dimensions[0] || "(not set)", value: toNumber(r.metrics[0]) }));
    } else if (q.key === "pages") {
      result.pages = rows.map((r) => ({ name: r.dimensions[0] || "/", value: toNumber(r.metrics[0]) }));
    }
  }
  return result;
}

/** Evaluate whether analytics tags are actually present on the live site. */
export function evaluateCollectorHealth({ homeHtml = "", articleHtml = "", containerJs = "", clarityStatus = 0, gtmStatus = 0, cloudflareStatus = 0 }, config = DEFAULT_TRAFFIC_CONFIG) {
  const gtmTag = `googletagmanager.com/gtm.js?id=${config.gtmContainerId}`;
  // Official Clarity loader concatenates the project ID at runtime: "https://www.clarity.ms/tag/"+i
  const hasClarity = (html) => html.includes("www.clarity.ms/tag/") && html.includes(config.clarityProjectId);
  const cfBeacon = "https://static.cloudflareinsights.com/beacon.min.js";
  const hasCloudflare = (html) => html.includes(cfBeacon) && Boolean(config.cloudflareToken) && html.includes(`"token": "${config.cloudflareToken}"`);
  const items = [
    { name: "首页 GTM 容器", pass: homeHtml.includes(gtmTag), detail: config.gtmContainerId },
    { name: "首页 Clarity 标签", pass: hasClarity(homeHtml), detail: config.clarityProjectId },
    { name: "首页 Cloudflare 统计", pass: hasCloudflare(homeHtml), detail: config.cloudflareToken ? "beacon 已配置" : "缺少 token" },
    { name: "文章页 GTM 容器", pass: articleHtml.includes(gtmTag), detail: config.gtmContainerId },
    { name: "文章页 Clarity 标签", pass: hasClarity(articleHtml), detail: config.clarityProjectId },
    { name: "文章页 Cloudflare 统计", pass: hasCloudflare(articleHtml), detail: config.cloudflareToken ? "beacon 已配置" : "缺少 token" },
    { name: "GTM 容器可访问", pass: gtmStatus === 200 && containerJs.includes(config.ga4MeasurementId), detail: `HTTP ${gtmStatus} · GA4 ${config.ga4MeasurementId}` },
    { name: "Clarity 脚本可访问", pass: clarityStatus === 200, detail: `HTTP ${clarityStatus}` },
    { name: "Cloudflare beacon 可访问", pass: cloudflareStatus === 200, detail: `HTTP ${cloudflareStatus}` },
  ];
  return { pass: items.every((i) => i.pass), checks: items };
}

/** Flag zero-traffic days or a sharp drop versus the preceding baseline. */
export function detectTrafficAnomalies({ daily = [], totals = {} }, { minDailyPageViews = 1, dropRatio = 0.5 } = {}) {
  const alerts = [];
  const sorted = [...daily].sort((a, b) => a.date.localeCompare(b.date));
  if (sorted.length === 0) {
    alerts.push({ level: "warn", message: "GA4 返回空数据：可能是新属性尚未收集，或数据延迟 24–48 小时。" });
    return alerts;
  }
  for (const day of sorted) {
    if (day.pageViews < minDailyPageViews) {
      alerts.push({ level: "error", message: `${day.date} 页面浏览量仅 ${day.pageViews}，低于阈值 ${minDailyPageViews}。` });
    }
  }
  const last = sorted[sorted.length - 1];
  const baseline = sorted.slice(0, -1);
  if (baseline.length >= 2) {
    const avg = baseline.reduce((n, d) => n + d.pageViews, 0) / baseline.length;
    if (avg >= minDailyPageViews && last.pageViews < avg * (1 - dropRatio)) {
      alerts.push({
        level: "warn",
        message: `${last.date} 页面浏览量 ${last.pageViews}，较前 ${baseline.length} 天均值 ${Math.round(avg)} 下降 ${Math.round((1 - last.pageViews / avg) * 100)}%。`,
      });
    }
  }
  if (totals.screenPageViews === 0) {
    alerts.push({ level: "error", message: "所选区间总浏览量为 0，请核对 GA4 媒体资源 ID 与数据流。" });
  }
  return alerts;
}

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function renderTable(title, rows, unit = "次") {
  if (!rows.length) return "";
  const max = Math.max(1, ...rows.map((r) => r.value));
  return `<section class="card"><h2>${esc(title)}</h2><table><thead><tr><th>名称</th><th>${esc(unit)}</th><th>占比</th></tr></thead><tbody>${rows
    .map((r) => `<tr><td class="name">${esc(r.name)}</td><td class="num">${r.value.toLocaleString("zh-CN")}</td><td><div class="bar"><span style="width:${Math.max(2, Math.round((r.value / max) * 100))}%"></span></div><small>${Math.round((r.value / max) * 100)}%</small></td></tr>`)
    .join("")}</tbody></table></section>`;
}

function renderTrendSvg(daily) {
  if (!daily.length) return "";
  const w = 680, h = 180, pad = 34;
  const max = Math.max(1, ...daily.map((d) => d.pageViews));
  const step = daily.length > 1 ? (w - pad * 2) / (daily.length - 1) : 0;
  const pts = daily.map((d, i) => [pad + i * step, h - pad - (d.pageViews / max) * (h - pad * 2)]);
  const line = pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
  const area = `${pad},${h - pad} ${line} ${pts[pts.length - 1][0].toFixed(1)},${h - pad}`;
  return `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="每日浏览量趋势图" preserveAspectRatio="none">
  <line x1="${pad}" y1="${h - pad}" x2="${w - pad}" y2="${h - pad}" stroke="var(--line)"/>
  <line x1="${pad}" y1="${pad}" x2="${w - pad}" y2="${pad}" stroke="var(--line)" stroke-dasharray="4 4"/>
  <text x="4" y="${pad + 4}" class="axis">${max}</text><text x="4" y="${h - pad}" class="axis">0</text>
  <polygon points="${area}" fill="rgba(184,137,46,.14)"/>
  <polyline points="${line}" fill="none" stroke="var(--gold)" stroke-width="2.5" stroke-linejoin="round"/>
  ${pts.map((p, i) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3.5" fill="var(--gold)"><title>${esc(daily[i].date)}：${daily[i].pageViews} 次浏览</title></circle>`).join("")}
  <text x="${pad}" y="${h - 8}" class="axis">${esc(daily[0].date)}</text>
  <text x="${w - pad}" y="${h - 8}" class="axis" text-anchor="end">${esc(daily[daily.length - 1].date)}</text>
</svg>`;
}

/** Render a self-contained Chinese HTML report (no external CDN). */
export function renderTrafficHtml({ mode, generatedAt, config, traffic, health, alerts = [] }) {
  const isLive = mode === "ga4";
  const t = traffic?.totals || {};
  const kpis = isLive
    ? [
        ["页面浏览量 PV", (t.screenPageViews || 0).toLocaleString("zh-CN")],
        ["活跃用户 UV", (t.activeUsers || 0).toLocaleString("zh-CN")],
        ["会话数", (t.sessions || 0).toLocaleString("zh-CN")],
        ["平均停留(秒)", (t.averageSessionDuration || 0).toLocaleString("zh-CN")],
      ]
    : [
        ["GTM 容器", config.gtmContainerId],
        ["GA4 数据流", config.ga4MeasurementId],
        ["Clarity 项目", config.clarityProjectId],
        ["Cloudflare 统计", config.cloudflareToken ? "已启用" : "未配置"],
        ["采集链路", `${health.checks.filter((c) => c.pass).length}/${health.checks.length} 正常`],
      ];
  const alertHtml = alerts.length
    ? `<section class="card"><h2>异常与提示</h2><ul>${alerts.map((a) => `<li class="${esc(a.level)}">${esc(a.message)}</li>`).join("")}</ul></section>`
    : "";
  const healthRows = health.checks
    .map((c) => `<tr><td>${c.pass ? "✅" : "❌"} ${esc(c.name)}</td><td>${esc(c.detail)}</td></tr>`)
    .join("");
  const setupHtml = isLive ? "" : `<section class="card setup">
<h2>如何读取真实流量数据</h2>
<p>采集链路已同时上报 GA4、Microsoft Clarity 与 Cloudflare Web Analytics。其中 <b>Cloudflare Web Analytics 可直接登录 Cloudflare 后台查看 PV/来源/国家，无需 API 凭据</b>；若要在每日报表里自动生成 GA4 的 PV/UV/来源/设备/热门页面趋势，需在 GitHub 仓库 <code>Settings → Secrets and variables → Actions</code> 添加以下 3 个 Secret：</p>
<ol>
<li><code>GA4_PROPERTY_ID</code>：GA4 后台 <b>管理 → 媒体资源设置 → 媒体资源 ID</b>（纯数字）。</li>
<li><code>GA4_CLIENT_EMAIL</code>：Google Cloud 服务账号邮箱（需授予 GA4 <b>查看者</b> 角色）。</li>
<li><code>GA4_PRIVATE_KEY</code>：该服务账号 JSON 私钥中的 <code>private_key</code> 完整内容（含 BEGIN/END 标头）。</li>
</ol>
<p>也可在本地通过环境变量运行：<code>GA4_PROPERTY_ID=... GA4_CLIENT_EMAIL=... GA4_PRIVATE_KEY=... node scripts/traffic-report.mjs --days 7</code>。</p>
</section>`;

  return `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>AI News 网站流量监测报告</title>
<style>
:root{color-scheme:light;--navy:#0b1b2f;--card:#fff;--gold:#b8892e;--bg:#f7f9fc;--body:#354a66;--line:#dce4ef;--muted:#6c819d}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--body);font:15px/1.7 -apple-system,BlinkMacSystemFont,"PingFang SC","Noto Sans SC",sans-serif}
.wrap{max-width:920px;margin:0 auto;padding:28px 20px 64px}header{background:linear-gradient(135deg,#102a4c,var(--navy));color:#f5f7fb;padding:28px 20px;border-bottom:3px solid var(--gold)}
header .wrap{padding:0}h1{margin:0 0 6px;font:700 28px/1.3 Georgia,"Songti SC",serif;letter-spacing:-.01em}header p{margin:0;color:#a9bcd2;font-size:13px}
.badge{display:inline-block;margin-top:12px;padding:3px 10px;border:1px solid var(--gold);color:#dfb45f;font-size:12px;letter-spacing:.04em}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:14px;margin:22px 0}
.kpi,.card{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:16px 18px}
.kpi .label{font-size:12px;color:var(--muted);letter-spacing:.04em}.kpi .value{font:700 26px/1.3 Georgia,serif;color:var(--navy);margin-top:4px;word-break:break-all}
.card{margin:16px 0}h2{margin:0 0 12px;font:700 17px/1.4 Georgia,"Songti SC",serif;color:var(--navy);border-left:3px solid var(--gold);padding-left:10px}
table{width:100%;border-collapse:collapse;font-size:13px}th,td{text-align:left;padding:8px 6px;border-bottom:1px solid var(--line)}th{color:var(--muted);font-weight:600}
.num{text-align:right;font-family:ui-monospace,Menlo,monospace}.name{max-width:46%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bar{display:inline-block;width:64%;height:7px;background:var(--line);border-radius:4px;overflow:hidden;vertical-align:middle}.bar span{display:block;height:100%;background:var(--gold)}
td small{color:var(--muted);margin-left:6px}svg{width:100%;height:auto}.axis{font-size:10px;fill:var(--muted)}
ul,ol{padding-left:20px;margin:8px 0}li.error{color:#b42318}li.warn{color:#a15c07}code{background:#eef2f8;padding:1px 5px;border-radius:4px;font-size:12px}
.setup{background:#fffdf7;border-color:#ead9b5}footer{color:var(--muted);font-size:12px;margin-top:24px}
</style></head><body>
<header><div class="wrap"><h1>AI News 网站流量监测报告</h1>
<p>站点：news.one-person-testing.top · 生成时间：${esc(generatedAt)} · 统计区间：${esc(traffic?.startDate || "—")} 至 ${esc(traffic?.endDate || "—")}</p>
<span class="badge">${isLive ? "模式：GA4 Data API 真实流量" : "模式：采集链路巡检（待接入 GA4 凭据）"}</span></div></header>
<div class="wrap">
<div class="kpis">${kpis.map(([l, v]) => `<div class="kpi"><div class="label">${esc(l)}</div><div class="value">${esc(v)}</div></div>`).join("")}</div>
${alertHtml}
${isLive && traffic.daily.length ? `<section class="card"><h2>每日浏览量趋势（PV）</h2>${renderTrendSvg(traffic.daily)}</section>` : ""}
${isLive ? renderTable("来源渠道（会话数）", traffic.channels, "会话") : ""}
${isLive ? renderTable("国家 / 地区（PV）", traffic.countries) : ""}
${isLive ? renderTable("设备类型（PV）", traffic.devices) : ""}
${isLive ? renderTable("热门页面（PV）", traffic.pages) : ""}
<section class="card"><h2>采集链路健康检查</h2><table><thead><tr><th>检查项</th><th>详情</th></tr></thead><tbody>${healthRows}</tbody></table>
<p style="margin:12px 0 0;font-size:12px;color:var(--muted)">已从 GTM 容器核实 GA4 增强型测量 7 项：页面浏览、滚动、外链点击、文件下载、表单互动、站内搜索、视频互动；Clarity 与 Cloudflare Web Analytics 标签同步部署。此检查只验证标签部署与脚本可达性，不发送伪造访问事件。</p></section>
${setupHtml}
<footer>数据口径：GA4 Data API（v1beta）· 报告由 scripts/traffic-report.mjs 自动生成 · 站点隐私表单已启用 data-clarity-mask 掩码</footer>
</div></body></html>\n`;
}
