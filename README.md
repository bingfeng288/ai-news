# AI News

> 每日人工智能新闻聚合与展示的静态网站 · A static site that aggregates and displays daily AI news.

---

## 简介 / Overview

**中文** — AI News 是一个纯前端静态网站，每日自动抓取并聚合人工智能领域的新闻，支持中英双语、暗/亮主题切换、邮件订阅与历史版本浏览。新闻数据存放在 `data/news.json`，由原生 JavaScript 负责渲染。

**EN** — AI News is a pure-frontend static site that automatically aggregates daily AI news. It supports a bilingual (zh/en) interface, dark/light theme switching, email subscription, and historical edition browsing. News data lives in `data/news.json` and is rendered with vanilla JavaScript.

---

## 功能特性 / Features

- 中英双语界面，语言偏好持久化（localStorage）· Bilingual UI with persisted language preference
- 暗色 / 亮色主题切换 · Dark / light theme toggle
- 新闻网格、分类筛选、文章详情、相关推荐 · News grid, category filter, detail view, related articles
- 阅读历史（基于 hash 路由 + localStorage，上限 20 条）· Reading history via hash routing + localStorage (capped at 20)
- Supabase 用户认证与订阅偏好 · Supabase auth and subscription preferences
- Resend 邮件订阅与每日简报 · Email subscription and daily newsletter via Resend
- 历史版本浏览 · Edition history browsing
- 每日 7:30 自动化更新（RSS 采集 + 交叉核验 + 静态重建 + 推送 GitHub）· Daily 07:30 automated update with RSS crawling, verification and static rebuild
- 真实发布时间与阅读时长（`publishedAt` + 按正文实际字数计算）· Real publish timestamps and reading time computed from actual body length
- SEO/GEO：静态预渲染全部文章与归档页、JSON-LD、sitemap、RSS、`robots.txt`、`llms.txt` · Static pre-rendering, JSON-LD, sitemap, RSS and llms.txt
- 网站监控：GitHub Actions 每 15 分钟巡检可用性、新鲜度与 SEO/GEO 端点，异常邮件告警 · 15-minute availability, freshness and SEO/GEO checks with email alerts

---

## 技术栈 / Tech Stack

| 层 / Layer | 选型 / Choice |
|-----------|---------------|
| 前端 / Frontend | 原生 HTML / CSS / JavaScript（无框架）· Vanilla, no framework |
| 认证与数据 / Auth & Data | Supabase JS SDK |
| 邮件 / Email | Resend |
| 测试 / Testing | Playwright（端到端）· Playwright (E2E) |
| 部署 / Deploy | Vercel 构建 + Cloudflare DNS 代理 + 自定义域名 `news.one-person-testing.top` |
| 自动化 / Automation | WorkBuddy 定时任务（每日 07:30）· Scheduled task at 07:30 |

---

## 目录结构 / Project Structure

```
ai-news/
├── index.html            # SPA 入口 / SPA entry (nav, grid, auth modal, footer)
├── js/
│   ├── app.js           # 主逻辑：状态、主题、渲染、路由 / core app logic
│   ├── auth.js          # Supabase 认证 / Supabase auth
│   └── i18n.js          # 中英双语字典 / bilingual dictionary
├── css/
│   └── style.css        # 全局样式与主题变量 / global styles & theme vars
├── data/
│   ├── news.json        # 当前新闻数据源（按日期组织）/ current news data
│   ├── archive/         # 历史版本归档 / historical editions
│   └── news.schema.json # 数据格式校验 schema / validation schema
├── api/                 # Vercel serverless（邮件订阅、简报）/ serverless functions
├── tests/               # Playwright 端到端测试 / E2E tests
├── scripts/
│   ├── sources.json     # 9 个公开 RSS/Atom 源与关键词 / feed sources
│   ├── crawl-news.mjs   # 新闻采集爬虫 / news feed crawler
│   ├── build-site.mjs   # 静态预渲染 + SEO/GEO 产物生成器 / SSG builder
│   ├── monitor-site.mjs # 可用性与内容巡检 / site availability monitor
│   ├── lib/             # 解析、生成、监控纯函数 / pure helper modules
│   └── validate-news.js # news.json schema 校验 / schema validator
├── articles/<date>/     # 静态文章页（双语 + NewsArticle JSON-LD）
├── archive/<date>.html  # 静态归档页 / static edition archive pages
├── robots.txt / sitemap.xml / feed.xml / llms.txt / llms-full.txt
├── .github/workflows/monitor.yml  # 每 15 分钟巡检 / 15-min monitor
└── vercel.json          # Vercel 配置（含每日简报 cron）/ Vercel config
```

---

## 本地开发 / Local Development

```bash
npm install
npm run serve        # 本地静态服务，端口 3456 / local static server on :3456
# 打开 http://localhost:3456
```

---

## 测试 / Testing

端到端测试基于 [Playwright](https://playwright.dev/)，覆盖首页、导航路由、i18n、主题、阅读历史、图片可用性、响应式、可访问性与性能等 **10 个 spec 文件、共 88 个用例**，并在 3 种设备上执行：

E2E tests use Playwright across **10 spec files / 88 cases**, executed on 3 device projects:

- `chromium` — 桌面 Chrome / Desktop Chrome
- `mobile-chrome` — Pixel 5 移动端 / Mobile
- `tablet` — iPad (gen 7) 平板 / Tablet

```bash
npm test                 # 运行全部（三端）/ run all projects
npm run test:chromium    # 仅桌面 Chrome / desktop only
npm run test:mobile      # 仅移动端 / mobile only
npm run test:ui          # 交互式 UI 模式 / interactive UI mode
npm run test:report      # 查看 HTML 报告 / open HTML report
npm run test:unit        # 单元测试 / unit tests (Vitest)
npm run lint             # 代码检查 / ESLint
npm run validate:schema  # 校验 news.json 格式 / validate news data
npm run site:check       # 校验静态预渲染与 SEO/GEO 产物是否最新 / verify static artifacts
```

测试报告见 [TEST_REPORT.md](./TEST_REPORT.md)。

See [TEST_REPORT.md](./TEST_REPORT.md) for the latest test report.

---

## 部署 / Deployment

CI/CD 链路（自动）：

The delivery pipeline (automatic):

```
AI 工具 / 定时任务 (07:30)
   │ 抓取新闻 → 写 data/news.json → git push
   ▼
GitHub (main) ── push 触发 webhook
   ▼
Vercel ──────── 拉取仓库、构建、部署（源站 ai-news.vercel.app）
   ▼
Cloudflare ──── DNS 托管 + 代理回源（在前）/ DNS hosting + proxy (in front)
   ▼
news.one-person-testing.top ────────────────────── reachable via Cloudflare
```

- 推送 `main` 即触发 Vercel 自动构建部署。· Pushing to `main` triggers Vercel auto-deploy.
- 域名 DNS 托管于 Cloudflare，CNAME 回源到 Vercel 子域。· DNS is hosted on Cloudflare, CNAME-proxied to the Vercel subdomain.
- `vercel.json` 内含每日 01:00 UTC 的简报 cron。· `vercel.json` includes a daily 01:00 UTC newsletter cron.

---

## 采集、SEO/GEO 与监控 / Crawler, SEO/GEO & Monitoring

### 1. 新闻采集爬虫 / News Feed Crawler

零第三方依赖，读取 `scripts/sources.json` 中 9 个已验证的公开 RSS/Atom 源（OpenAI、DeepMind、Google AI、TechCrunch AI、The Verge AI、MIT TR AI、WIRED AI、量子位、IT之家），并发抓取、解析、去重（URL 归一 + 标题归一）、按「来源权重 + 时效 + AI 关键词」打分，输出候选池 `data/candidates/YYYY-MM-DD.json`（已 gitignore）供 07:30 自动化选题。

```bash
npm run crawl:news                       # 抓当日候选（默认 40 条）
node scripts/crawl-news.mjs --dry-run    # 只打印摘要，不写文件
node scripts/crawl-news.mjs --strict-date --limit 20
node scripts/crawl-news.mjs --fixture unit/fixtures.json --no-network
```

单个源超时或失败不阻塞整体（`--dry-run` 与单测可完全离线）。· Per-source failures are isolated and reported, never abort the run.

### 2. 静态预渲染 + SEO/GEO / Static Pre-rendering & GEO

SPA 的 SEO 根因是爬虫拿到的初始 HTML 没有文章正文。为此所有 88 期归档与 965 篇文章均生成独立可抓取静态页，首页 `<head>` 与容器内注入当期 meta/JSON-LD/预渲染内容；站内 hash 路由交互保持不变。

| 产物 / Artifact | 作用 / Purpose |
|---|---|
| `articles/<date>/<id>.html` | 双语全文 + `NewsArticle` + `BreadcrumbList` JSON-LD + canonical + hreflang |
| `archive/<date>.html` | 当期全部文章索引 + `ItemList` JSON-LD |
| `robots.txt` | 允许主流搜索引擎与 GPTBot / ClaudeBot / PerplexityBot / Google-Extended |
| `sitemap.xml` | 首页 + 88 归档 + 965 文章，含 `lastmod` |
| `feed.xml` | RSS 2.0，供聚合器订阅 |
| `llms.txt` | GEO 入口：站点说明、分类、近 15 期链接与引用指引 |
| `llms-full.txt` | GEO 全量索引：全部文章双语标题与摘要 |
| `og-default.svg` | 社交分享默认图（深蓝+金） |

```bash
npm run build:site   # 生成/刷新全部静态产物（幂等）
npm run site:check   # 校验产物与当前数据一致，不一致退出码 1
```

支持 `?lang=en` / `?lang=zh` 覆盖语言偏好，使 `hreflang` 真实生效。

### 3. 网站监控 / Website Monitoring

GitHub Actions（`.github/workflows/monitor.yml`）每 15 分钟运行 `scripts/monitor-site.mjs`，共 26 项检查：首页与关键端点 HTTP 状态/耗时、内容新鲜度（≤26h）、首页 SEO 标签与 JSON-LD 完整性、当期文章页双语与结构化数据、静态 SEO/GEO 端点。结果自动写入 GitHub Step Summary；失败时上传 JSON 报告并按配置发邮件告警，退出码 1。

```bash
SITE_URL=https://news.one-person-testing.top npm run monitor   # 手动运行巡检
```

邮件告警需在 GitHub 仓库 Settings → Secrets and variables → Actions 配置：

| Secret | 说明 / Description |
|---|---|
| `RESEND_API_KEY` | Resend API Key（与简报共用） |
| `ALERT_EMAIL` | 告警收件邮箱，多个用逗号分隔 |
| `ALERT_FROM` | 可选，发件人，默认 `AI News Monitor <monitor@news.one-person-testing.top>`；若 Resend 验证的是其他发件域名，配置此 Secret 即可覆盖 |

workflow 默认超时阈值 `MAX_RESPONSE_MS=10000`（兼容 Vercel 冷启动）。本地验证可加 `EXPECTED_CANONICAL=https://news.one-person-testing.top` 覆盖 canonical 断言。

---

## 数据格式 / Data Format

`data/news.json` 由一篇 `featured`（头条，id:0）与若干 `articles`（id:1..N）组成；每篇含双语 `en` / `zh` 的对象（title / excerpt / content）以及 `category`、`image`、`publishedAt`、`date` 等字段。**不要写 `readTime` / `timeAgo`**：阅读时长由正文实际字数计算，相对发布时间由 `publishedAt` 与当前时间动态计算。

`data/news.json` consists of one `featured` (id:0) and N `articles` (id:1..N). Each item has bilingual `en` / `zh` objects (title / excerpt / content) plus `category`, `image`, `publishedAt`, `date`. **Do not write `readTime` / `timeAgo`**: reading time is derived from the actual body, and relative publish time from `publishedAt`.

- `category` 取值：`llm` / `cv` / `robotics` / `ethics` / `healthcare` / `research` / `business` / `infra` / `policy`
- `image` 必须为可公开访问的 URL（image-validity 测试会校验加载成功）· URL must be reachable (image-validity test asserts load success)
- 修改数据后请运行 `node scripts/validate-news.js` 校验。· Run the validator after editing data.

---

## 许可证 / License

MIT — 见 [LICENSE](./LICENSE)。· See [LICENSE](./LICENSE).
