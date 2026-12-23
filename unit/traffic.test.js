import { describe, it, expect } from "vitest";
import { Buffer } from "node:buffer";
import { generateKeyPairSync, createVerify } from "node:crypto";
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  loadTrafficConfig,
  createGa4Jwt,
  buildGa4ReportRequest,
  parseGa4Response,
  evaluateCollectorHealth,
  detectTrafficAnomalies,
  renderTrafficHtml,
} from "../scripts/lib/traffic.mjs";
import { runTrafficReport } from "../scripts/traffic-report.mjs";

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const PEM = privateKey.export({ type: "pkcs8", format: "pem" });
const CF_TOKEN = JSON.parse(readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), "../cloudflare.json"), "utf8")).token;
const CF_BEACON = `<script type='module' src='https://static.cloudflareinsights.com/beacon.min.js' data-cf-beacon='{"token": "${CF_TOKEN}"}'></script>`;
const CONFIG = {
  gtmContainerId: "GTM-5H9RBDFF",
  ga4MeasurementId: "G-JWYNCYHMDE",
  clarityProjectId: "zx31eep4th",
  cloudflareToken: CF_TOKEN,
  minDailyPageViews: 1,
  dropRatio: 0.5,
};

describe("loadTrafficConfig", () => {
  it("reads traffic.json and lets env override credentials", () => {
    const dir = mkdtempSync(join(tmpdir(), "traffic-cfg-"));
    try {
      const p = join(dir, "traffic.json");
      writeFileSync(p, JSON.stringify({ ...CONFIG, ga4PropertyId: "111222333" }));
      const cfg = loadTrafficConfig({ configPath: p, env: {} });
      expect(cfg.ga4PropertyId).toBe("111222333");
      expect(cfg.hasGa4Credentials).toBe(false);
      const withEnv = loadTrafficConfig({
        configPath: p,
        env: { GA4_PROPERTY_ID: "999888777", GA4_CLIENT_EMAIL: "svc@example.iam.gserviceaccount.com", GA4_PRIVATE_KEY: PEM.replace(/\n/g, "\\n") },
      });
      expect(withEnv.ga4PropertyId).toBe("999888777");
      expect(withEnv.hasGa4Credentials).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("never throws on broken JSON or missing file", () => {
    const dir = mkdtempSync(join(tmpdir(), "traffic-cfg-"));
    try {
      const p = join(dir, "traffic.json");
      writeFileSync(p, "{broken");
      expect(loadTrafficConfig({ configPath: p, env: {} }).ga4PropertyId).toBe("");
      expect(loadTrafficConfig({ configPath: join(dir, "none.json"), env: {} }).gtmContainerId).toBe("GTM-5H9RBDFF");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("GA4 JWT and request building", () => {
  it("signs a verifiable RS256 JWT with analytics.readonly scope", () => {
    const jwt = createGa4Jwt({
      clientEmail: "svc@example.iam.gserviceaccount.com",
      privateKey: PEM,
      now: new Date("2026-12-23T00:00:00Z"),
    });
    const [h, p, s] = jwt.split(".");
    const header = JSON.parse(Buffer.from(h, "base64url").toString("utf8"));
    const payload = JSON.parse(Buffer.from(p, "base64url").toString("utf8"));
    expect(header).toEqual({ alg: "RS256", typ: "JWT" });
    expect(payload.iss).toBe("svc@example.iam.gserviceaccount.com");
    expect(payload.scope).toBe("https://www.googleapis.com/auth/analytics.readonly");
    expect(payload.aud).toBe("https://oauth2.googleapis.com/token");
    expect(payload.exp - payload.iat).toBe(3600);
    const verify = createVerify("RSA-SHA256");
    verify.update(`${h}.${p}`);
    expect(verify.verify(publicKey, Buffer.from(s, "base64url"))).toBe(true);
  });

  it("returns empty JWT when credentials are missing", () => {
    expect(createGa4Jwt({ clientEmail: "", privateKey: PEM })).toBe("");
  });

  it("builds a runReport request with dimensions, metrics and ordering", () => {
    const body = buildGa4ReportRequest({
      dimensions: ["date"],
      metrics: ["screenPageViews", "activeUsers"],
      startDate: "2026-12-16",
      endDate: "2026-12-22",
    });
    expect(body.dateRanges).toEqual([{ startDate: "2026-12-16", endDate: "2026-12-22" }]);
    expect(body.dimensions).toEqual([{ name: "date" }]);
    expect(body.metrics).toEqual([{ name: "screenPageViews" }, { name: "activeUsers" }]);
    expect(body.orderBys[0].metric.metricName).toBe("screenPageViews");
  });

  it("parses GA4 rows with missing values as zero", () => {
    expect(parseGa4Response({
      rows: [
        { dimensionValues: [{ value: "2026-12-22" }], metricValues: [{ value: "42" }, {}] },
      ],
    })).toEqual([{ dimensions: ["2026-12-22"], metrics: [42, 0] }]);
    expect(parseGa4Response({})).toEqual([]);
  });
});

describe("collector health and anomaly detection", () => {
  const healthy = {
    homeHtml: `<script async src="https://www.googletagmanager.com/gtm.js?id=GTM-5H9RBDFF"></script><script>t.src="https://www.clarity.ms/tag/"+i;}(window,document,"clarity","script","zx31eep4th");</script>${CF_BEACON}`,
    articleHtml: `<script async src="https://www.googletagmanager.com/gtm.js?id=GTM-5H9RBDFF"></script><script>t.src="https://www.clarity.ms/tag/"+i;}(window,document,"clarity","script","zx31eep4th");</script>${CF_BEACON}`,
    containerJs: 'window.gtag("config","G-JWYNCYHMDE")',
    gtmStatus: 200,
    clarityStatus: 200,
    cloudflareStatus: 200,
  };

  it("passes when GTM, GA4, Clarity and Cloudflare are deployed on home and article pages", () => {
    const result = evaluateCollectorHealth(healthy, CONFIG);
    expect(result.pass).toBe(true);
    expect(result.checks).toHaveLength(9);
  });

  it("fails when the GA4 measurement ID is missing from the GTM container", () => {
    const result = evaluateCollectorHealth({ ...healthy, containerJs: "/* empty */" }, CONFIG);
    expect(result.pass).toBe(false);
    expect(result.checks.find((c) => c.name === "GTM 容器可访问").pass).toBe(false);
  });

  it("fails when the Clarity loader lacks the configured project ID", () => {
    const result = evaluateCollectorHealth({
      ...healthy,
      homeHtml: healthy.homeHtml.replace('"zx31eep4th"', '"wrongid12"'),
    }, CONFIG);
    expect(result.pass).toBe(false);
    expect(result.checks.find((c) => c.name === "首页 Clarity 标签").pass).toBe(false);
  });

  it("fails when the Cloudflare beacon has the wrong token", () => {
    const result = evaluateCollectorHealth({
      ...healthy,
      homeHtml: healthy.homeHtml.replace(CF_TOKEN, "0".repeat(32)),
    }, CONFIG);
    expect(result.pass).toBe(false);
    expect(result.checks.find((c) => c.name === "首页 Cloudflare 统计").pass).toBe(false);
  });

  it("flags zero-traffic days and sharp drops", () => {
    const alerts = detectTrafficAnomalies({
      daily: [
        { date: "2026-12-20", pageViews: 100 },
        { date: "2026-12-21", pageViews: 120 },
        { date: "2026-12-22", pageViews: 10 },
      ],
      totals: { screenPageViews: 230 },
    }, { minDailyPageViews: 1, dropRatio: 0.5 });
    expect(alerts.some((a) => a.level === "warn" && a.message.includes("下降"))).toBe(true);
    expect(detectTrafficAnomalies({ daily: [], totals: {} })[0].level).toBe("warn");
    expect(detectTrafficAnomalies({
      daily: [{ date: "2026-12-22", pageViews: 0 }],
      totals: { screenPageViews: 0 },
    }).filter((a) => a.level === "error")).toHaveLength(2);
  });
});

describe("HTML report and CLI integration", () => {
  const health = evaluateCollectorHealth({
    homeHtml: `<script src="https://www.googletagmanager.com/gtm.js?id=GTM-5H9RBDFF"></script><script>t.src="https://www.clarity.ms/tag/"+i;}(window,document,"clarity","script","zx31eep4th");</script>${CF_BEACON}`,
    articleHtml: `<script src="https://www.googletagmanager.com/gtm.js?id=GTM-5H9RBDFF"></script><script>t.src="https://www.clarity.ms/tag/"+i;}(window,document,"clarity","script","zx31eep4th");</script>${CF_BEACON}`,
    containerJs: '"G-JWYNCYHMDE"',
    gtmStatus: 200,
    clarityStatus: 200,
    cloudflareStatus: 200,
  }, CONFIG);

  it("renders Chinese health report with setup guidance when GA4 is unconfigured", () => {
    const html = renderTrafficHtml({ mode: "health", generatedAt: "2026-12-23T00:00:00Z", config: CONFIG, health });
    expect(html).toContain("AI News 网站流量监测报告");
    expect(html).toContain("采集链路巡检");
    expect(html).toContain("GA4_PROPERTY_ID");
    expect(html).toContain("GTM-5H9RBDFF");
    expect(html).not.toContain("http://cdn");
  });

  it("renders real metrics, trend chart and dimension tables in ga4 mode", () => {
    const traffic = {
      startDate: "2026-12-16",
      endDate: "2026-12-22",
      totals: { screenPageViews: 250, activeUsers: 120, sessions: 140, averageSessionDuration: 32.5, bounceRate: 0.4 },
      daily: [{ date: "2026-12-21", pageViews: 100, activeUsers: 60 }, { date: "2026-12-22", pageViews: 150, activeUsers: 80 }],
      channels: [{ name: "Organic Search", value: 90 }],
      countries: [{ name: "中国", value: 120 }],
      devices: [{ name: "mobile", value: 140 }],
      pages: [{ name: "/", value: 80 }],
    };
    const html = renderTrafficHtml({ mode: "ga4", generatedAt: "2026-12-23T00:00:00Z", config: CONFIG, traffic, health, alerts: [] });
    expect(html).toContain("GA4 Data API 真实流量");
    expect(html).toContain("每日浏览量趋势");
    expect(html).toContain("<polyline");
    expect(html).toContain("Organic Search");
    expect(html).toContain("中国");
    expect(html).not.toContain("GA4_PROPERTY_ID");
  });

  it("runTrafficReport degrades gracefully without GA4 credentials", async () => {
    const html = `<script src="https://www.googletagmanager.com/gtm.js?id=GTM-5H9RBDFF"></script><script>t.src="https://www.clarity.ms/tag/"+i;}(window,document,"clarity","script","zx31eep4th");</script>${CF_BEACON}`;
    const fetchImpl = async (url) => ({
      status: 200,
      text: () => Promise.resolve(url.includes("gtm.js") ? '"G-JWYNCYHMDE"' : url.includes("news.json") ? '{"featured":{"date":"2026-12-22","id":0}}' : html),
    });
    const report = await runTrafficReport({
      now: new Date("2026-12-23T01:00:00Z"),
      config: { ...CONFIG, hasGa4Credentials: false },
      fetchImpl,
    });
    expect(report.mode).toBe("health");
    expect(report.pass).toBe(true);
    expect(report.startDate).toBe("2026-12-16");
    expect(report.endDate).toBe("2026-12-22");
    expect(report.health.pass).toBe(true);
  });
});
