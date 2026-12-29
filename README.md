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
- Supabase 用户认证、订阅偏好与找回密码（邮件重置链接 → 设置新密码）· Supabase auth, subscription preferences and password recovery via email
- Resend 邮件订阅与每日简报 · Email subscription and daily newsletter via Resend
- 历史版本浏览 · Edition history browsing
- 每日 7:30 自动化更新（RSS 采集 + 交叉核验 + 静态重建 + 推送 GitHub）· Daily 07:30 automated update with RSS crawling, verification and static rebuild
- 真实发布时间与阅读时长（`publishedAt` + 按正文实际字数计算）· Real publish timestamps and reading time computed from actual body length
- SEO/GEO：静态预渲染全部文章与归档页、JSON-LD、sitemap、RSS、`robots.txt`、`llms.txt` · Static pre-rendering, JSON-LD, sitemap, RSS and llms.txt
- 网站监控：GitHub Actions 每 15 分钟巡检可用性、新鲜度与 SEO/GEO 端点，异常邮件告警 · 15-minute availability, freshness and SEO/GEO checks with email alerts
- 设计系统 v2：深蓝+金双主题令牌、衬线标题/无衬线正文/等宽元数据、24px 线性图标集、五级按钮体系 · Design system v2 with dual-theme tokens, serif display type, 24px line icons and five button variants
- 站内搜索与期次筛选（`/` 聚焦、`Esc` 清空、分类 chips、按归档日期切换）· Site search and edition filtering with keyboard shortcuts
- 阅读体验：阅读进度条、字号切换、正文目录、返回顶部 · Reading progress, font scaling, article TOC and back-to-top
- 收藏与阅读历史：localStorage 持久化，历史页集中查看 · Bookmarks and reading history persisted in localStorage
- 评论、点赞与转发：Supabase 持久化（一人一赞、登录评论、匿名转发计数、作者脱敏、SPA 与静态文章页一致）· Comments, likes and shares backed by Supabase (one like per user, sign-in to comment, anonymous share counting, masked author names, consistent across SPA and static pages)

---

## 技术栈 / Tech Stack

| 层 / Layer | 选型 / Choice |
|-----------|---------------|
| 前端 / Frontend | 原生 HTML / CSS / JavaScript（无框架）· Vanilla, no framework |
| 认证与数据 / Auth & Data | Supabase JS SDK |
| 邮件 / Email | Resend |
| 测试 / Testing | Playwright（E2E，三端）+ Vitest（单元）+ pytest（Python UI/API/性能）· Playwright + Vitest + pytest |
| CI / 巡检 | GitHub Actions（push/PR 跑 E2E、每 15 分钟巡检线上）· GitHub Actions |
| 部署 / Deploy | Vercel 构建 + Cloudflare DNS 代理 + 自定义域名 `news.one-person-testing.top` |
| 自动化 / Automation | WorkBuddy 定时任务（每日 07:30）· Scheduled task at 07:30 |

---

## 目录结构 / Project Structure

```
ai-news/
├── index.html            # SPA 入口 / SPA entry (nav, grid, auth modal, footer)
├── clarity.json         # Microsoft Clarity 分析配置 / analytics config
├── js/
│   ├── app.js           # 主逻辑：状态、主题、渲染、路由 / core app logic
│   ├── auth.js          # Supabase 认证 / Supabase auth
│   ├── i18n.js          # 中英双语字典 / bilingual dictionary
│   ├── config.js        # 本地密钥（gitignored，需从模板复制）/ local keys (gitignored)
│   ├── public-config.js # 公开客户端配置（仅 Supabase URL + publishable key）/ public client config
│   ├── utils.js         # 通用工具 / shared utilities
│   └── modules/         # 路由、视图、搜索筛选、阅读工具、收藏、图标、主题等模块
│       ├── icons.js     # 24px 线性 SVG 图标集 / line icon set
│       ├── filters.js   # 搜索、分类 chips、期次筛选 / search & filters
│       ├── reader.js    # 阅读进度、字号、目录、返回顶部 / reader tools
│       ├── bookmarks.js # 收藏持久化 / bookmark persistence
│       ├── social-core.js   # 互动纯函数（文章键、脱敏、校验、分享 URL）/ pure social helpers
│       ├── social-widget.js # 评论/点赞/转发组件（SPA + 静态页）/ social widget
│       └── search-utils.js # 搜索/阅读纯函数 / pure helpers
├── css/
│   └── style.css        # 全局样式与主题变量 / global styles & theme vars
├── data/
│   ├── news.json        # 当前新闻数据源（按日期组织）/ current news data
│   ├── archive/         # 历史版本归档 + index.json / historical editions + index
│   ├── candidates/      # 爬虫候选池（gitignored）/ crawler candidates (gitignored)
│   └── news.schema.json # 数据格式校验 schema / validation schema
├── supabase/
│   └── social.sql       # 评论/点赞/转发建表、RLS 与统计 RPC / social schema & RLS
├── api/                 # Vercel serverless（邮件订阅、简报）/ serverless functions
├── tests/               # Playwright 端到端测试（14 spec / 108 用例 × 3 设备）/ E2E tests
├── unit/                # Vitest 单元测试（解析、生成、监控）/ unit tests (Vitest)
├── testing/             # Python pytest 套件（UI / API / 性能 + 用例文档）/ pytest suite
├── scripts/
│   ├── sources.json     # 公开 RSS/Atom 源与关键词 / feed sources
│   ├── crawl-news.mjs   # 新闻采集爬虫 / news feed crawler
│   ├── build-site.mjs   # 静态预渲染 + SEO/GEO 产物生成器 / SSG builder
│   ├── monitor-site.mjs # 可用性与内容巡检 / site availability monitor
│   ├── daily-news.sh    # 每日自动化入口脚本 / daily automation entry
│   ├── validate-news.js # news.json schema 校验 / schema validator
│   └── lib/             # 解析、生成、监控纯函数 / pure helper modules
├── articles/<date>/     # 静态文章页（双语 + NewsArticle JSON-LD）
├── archive/<date>.html  # 静态归档页 / static edition archive pages
├── robots.txt / sitemap.xml / feed.xml / llms.txt / llms-full.txt
├── .github/workflows/
│   ├── playwright.yml   # push/PR 触发 E2E / E2E on push & PR
│   └── monitor.yml      # 每 15 分钟巡检 / 15-min monitor
└── vercel.json          # Vercel 配置（含每日简报 cron）/ Vercel config
```

---

## 本地开发 / Local Development

前置：Node.js 20+（CI 使用 Node 20）。· Prerequisite: Node.js 20+ (CI uses Node 20).

```bash
npm install
npm run serve                        # 本地静态服务，端口 3456 / local static server on :3456
# 打开 http://localhost:3456
```

> 客户端配置统一由 `js/public-config.js` 提供（Supabase URL + publishable/anon key，由 RLS 保护），开箱即用。本地若要切换 Supabase 实例，直接修改该文件的两个值且**不要提交**；也可临时在控制台设置 `window.__APP_CONFIG__` 后在页面加载前注入。
> Client config lives in `js/public-config.js` (Supabase URL + publishable/anon key, protected by RLS) and works out of the box. To point local dev at another Supabase project, edit that file without committing, or inject `window.__APP_CONFIG__` before scripts load.

### 互动功能初始化 / Enable comments, likes and shares

首次部署后，在 Supabase Dashboard → SQL Editor 执行 `supabase/social.sql`（幂等，可重复运行），创建 `comments`、`article_likes`、`article_shares` 三张表、RLS 策略与 `article_social_stats` 统计 RPC。未执行时页面显示降级提示，不影响新闻浏览。

Run `supabase/social.sql` once in Supabase Dashboard → SQL Editor (idempotent) to create the three tables, RLS policies and the `article_social_stats` RPC. Until then the UI shows a graceful notice without affecting news reading.

`js/public-config.js` 只含 Supabase URL 与 publishable/anon key（浏览器公开密钥，由 RLS 保护），不含任何服务端密钥；页面不再引用 gitignored 的 `js/config.js`，避免线上 404。`config.template.js` 仅作为本地自定义覆盖的参考模板。

`js/public-config.js` contains only the Supabase URL and publishable/anon key (public by design, enforced by RLS); never store a server-side secret there. The gitignored `js/config.js` is no longer referenced by `index.html`, eliminating the production 404. `config.template.js` remains only as a reference for local overrides.

### 找回密码重定向配置 / Password reset redirect URLs

在 Supabase Dashboard → Authentication → URL Configuration → Redirect URLs 中添加 `https://news.one-person-testing.top/**`（本地开发可加 `http://localhost:3456/**`），否则重置密码邮件中的链接会被 Supabase 拒绝。登录弹窗点击「忘记密码？」发送重置邮件，用户点击邮件链接后自动打开「设置新密码」表单并清除地址栏中的一次性令牌。

Add `https://news.one-person-testing.top/**` (and `http://localhost:3456/**` for local development) under Supabase Dashboard → Authentication → URL Configuration → Redirect URLs, otherwise links in password reset emails are rejected. The "Forgot password?" link sends a reset email; clicking the email link opens the "Set New Password" form automatically and strips one-time tokens from the URL.

---

## 测试 / Testing

端到端测试基于 [Playwright](https://playwright.dev/)，覆盖首页、导航路由、i18n、主题、阅读历史、图片可用性、响应式、可访问性、性能、社交互动（评论 / 点赞 / 转发）、找回密码与 i18n 缓存安全等 **14 个 spec 文件、108 个用例**，并在 3 种设备上执行：

E2E tests use Playwright across **14 spec files / 108 cases**, executed on 3 device projects:

- `chromium` — 桌面 Chrome / Desktop Chrome
- `mobile-chrome` — Pixel 5 移动端 / Mobile
- `tablet` — iPad (gen 7) 平板 / Tablet

```bash
# JavaScript / Playwright
npm test                 # 运行全部（三端）/ run all projects
npm run test:chromium    # 仅桌面 Chrome / desktop only
npm run test:mobile      # 仅移动端 / mobile only
npm run test:ui          # 交互式 UI 模式 / interactive UI mode
npm run test:report      # 查看 HTML 报告 / open HTML report
npm run test:unit        # 单元测试 / unit tests (Vitest)
npm run lint             # 代码检查 / ESLint
npm run validate:schema  # 校验 news.json 格式 / validate news data
npm run site:check       # 校验静态预渲染与 SEO/GEO 产物是否最新 / verify static artifacts

# Python / pytest（UI + API + 性能测试；需 Python 3 + Chromium）
pip install -r testing/requirements.txt
python3 -m pytest testing -q                   # 全部用例（显式传 testing，忽略 testpaths）
python3 -m pytest testing -q -m api            # 仅 API 用例 / API cases only
```

运行 Python UI/API 测试前需先启动本地服务（`npm run serve`，`base_url` 默认 `http://localhost:3456`）。显式传入 `testing` 路径是为了绕过 `testing/pytest.ini` 中相对 rootdir 的 `testpaths`（仓库测试报告采用的同一形式）。
Start the local server (`npm run serve`, `base_url` defaults to `http://localhost:3456`) before running Python UI/API tests. Pass `testing` explicitly to bypass the rootdir-relative `testpaths` in `testing/pytest.ini` — the same form recorded in the test report.

JavaScript 测试报告见 [TEST_REPORT.md](./TEST_REPORT.md)，Python 用例设计见 [testing/docs/](./testing/docs/)。

JS test report: [TEST_REPORT.md](./TEST_REPORT.md). Python test-case docs: [testing/docs/](./testing/docs/).

CI：`.github/workflows/playwright.yml` 在 push / PR 到 `main` 时运行 Chromium E2E 并上传报告；`.github/workflows/monitor.yml` 每 15 分钟巡检线上（详见下方「网站监控」）。
CI: `playwright.yml` runs Chromium E2E on push/PR to `main`; `monitor.yml` checks the live site every 15 minutes (see "Website Monitoring" below).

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

SPA 的 SEO 根因是爬虫拿到的初始 HTML 没有文章正文。为此所有历史归档（当前 88 期）与文章均生成独立可抓取静态页，首页 `<head>` 与容器内注入当期 meta/JSON-LD/预渲染内容；站内 hash 路由交互保持不变。

> 数量以 `npm run site:check` 输出为准：`editions=88 pages=965` 是数据层的文章条目数；磁盘上实际唯一文章页为 944 个（差异见文末「已知问题」）。

| 产物 / Artifact | 作用 / Purpose |
|---|---|
| `articles/<date>/<id>.html` | 双语全文 + `NewsArticle` + `BreadcrumbList` JSON-LD + canonical + hreflang |
| `archive/<date>.html` | 当期全部文章索引 + `ItemList` JSON-LD |
| `robots.txt` | 允许主流搜索引擎与 GPTBot / ClaudeBot / PerplexityBot / Google-Extended |
| `sitemap.xml` | 首页 + 88 归档 + 文章页，含 `lastmod`（条目数随每日更新变化，以实际产物为准）|
| `feed.xml` | RSS 2.0，供聚合器订阅 |
| `llms.txt` | GEO 入口：站点说明、分类、近 15 期链接与引用指引 |
| `llms-full.txt` | GEO 全量索引：全部文章双语标题与摘要 |
| `og-default.svg` | 社交分享默认图（深蓝+金） |

本地 JS 资源统一带内容指纹 `?v=<8位>`（`scripts/lib/asset-version.mjs`）。任何 `js/` 改动会同时刷新首页与全部静态页的脚本 URL，避免浏览器 4 小时强缓存导致新旧 JS 混用（例如新弹窗配旧词典、界面裸露 `auth.xxx` 原始键）；`t()` 同时对缺键做跨语言回退。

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

### 4. 网站分析 / Analytics (Microsoft Clarity)

Clarity 免费提供热力图、会话回放与碰撞/死链洞察。接入为**构建期注入**，配置一次即覆盖首页、88 个归档页与全部文章静态页。

**获取 Project ID**：登录 https://clarity.microsoft.com → **Add new project** → 填站点 `https://news.one-person-testing.top` 与项目名 → 创建后进入 **Settings → Overview** 复制 10 位左右的 Project ID（形如 `abc12xyz34`；这是公开标识，不是密钥，可入库）。

**启用**：编辑仓库根目录 `clarity.json`：

```json
{
  "projectId": "你的 Project ID",
  "enabled": true,
  "consentMode": "auto"
}
```

| 字段 | 含义 |
|---|---|
| `projectId` | Clarity Project ID；留空或占位符时不注入任何脚本、零外部请求 |
| `enabled` | `false` 可临时关闭，无需删 ID |
| `consentMode` | `auto` 直接加载；`on-consent` 等待页面派发 `ai-news:consent` 事件后再加载并调用 `window.clarity("consent")`，用于接入 Cookie 同意横幅 |

环境变量可临时覆盖，优先级高于文件：`CLARITY_PROJECT_ID=abc12xyz34 CLARITY_ENABLED=false npm run build:site`。

```bash
npm run build:site   # 填好 ID 后重建全站
npm run site:check   # staleOrMissing=0
```

**隐私**：Clarity 默认屏蔽输入框、数字与邮箱；`index.html` 的订阅表单与登录表单额外标记 `data-clarity-mask="true"`，确保邮箱不进入会话回放。自定义事件可用官方 `window.clarity("event", "name")`。

**验证**：打开线上页面 → DevTools → Network，过滤 `clarity.ms`，应看到 `https://www.clarity.ms/tag/<projectId>` 200；等待几分钟后 Clarity 控制台显示实时会话。若 `projectId` 留空，则不会有该请求（属预期）。

---

## 数据格式 / Data Format

`data/news.json` 由一篇 `featured`（头条，id:0）与若干 `articles`（id:1..N）组成；每篇含双语 `en` / `zh` 的对象（title / excerpt / content）以及 `category`、`image`、`publishedAt`、`date` 等字段。**不要写 `readTime` / `timeAgo`**：阅读时长由正文实际字数计算，相对发布时间由 `publishedAt` 与当前时间动态计算。

`data/news.json` consists of one `featured` (id:0) and N `articles` (id:1..N). Each item has bilingual `en` / `zh` objects (title / excerpt / content) plus `category`, `image`, `publishedAt`, `date`. **Do not write `readTime` / `timeAgo`**: reading time is derived from the actual body, and relative publish time from `publishedAt`.

- `category` 取值：`llm` / `cv` / `robotics` / `ethics` / `healthcare` / `research` / `business` / `infra` / `policy`
- `image` 必须为可公开访问的 URL（image-validity 测试会校验加载成功）· URL must be reachable (image-validity test asserts load success)
- 修改数据后请运行 `node scripts/validate-news.js` 校验。· Run the validator after editing data.

---

## 已知问题 / Known Issues

- **`2026-07-06` 期 7 条新闻的 `date` 字段误写为 `2026-07-05`**：静态页路径由 `article.date` + `id` 决定，因此这 7 条（id 1–7）与 `2026-07-05` 期同 id 的新闻写到同一路径互相覆盖。表现：数据层 965 条文章，磁盘仅 944 个唯一文章页；`sitemap.xml` 含 14 个重复 `/articles/` URL。`npm run site:check` 仍通过（它只比对生成器产出的文件，不检测归档内部的 `date` 漂移）。修复需订正历史归档后重建，属数据订正而非代码缺陷。
  · Seven articles in the `2026-07-06` edition carry a wrong `date` (`2026-07-05`), so they overwrite same-id pages of the earlier edition. Result: 965 logical articles but 944 unique page files, and 14 duplicate `/articles/` URLs in the sitemap. `site:check` still passes because it compares generated output, not `date` consistency inside archives.

---

## 许可证 / License

MIT — 见 [LICENSE](./LICENSE)。· See [LICENSE](./LICENSE).
