# AGENTS.md — AI News

## 项目简介

AI News 是一个每日人工智能领域新闻聚合与展示的静态网站。前端纯 JavaScript 实现，通过 Supabase 进行用户认证与数据管理，支持中英双语（i18n）、暗/亮主题切换、邮件订阅（Resend）以及历史版本浏览。

## 核心源文件路由

| 文件 | 职责 |
|------|------|
| `index.html` | 单页应用入口，包含导航、新闻网格、分类、订阅表单、认证弹窗、页脚等所有 DOM 结构 |
| `js/app.js` | 主应用逻辑：状态管理、主题切换、新闻数据加载与渲染、路由（首页/详情/历史）、分类过滤 |
| `js/auth.js` | Supabase 认证模块：登录/注册/登出、会话管理、用户资料加载、订阅偏好 |
| `js/i18n.js` | 国际化模块：中英双语翻译字典、DOM 元素 `data-i18n` 属性批量翻译、语言切换 |
| `css/style.css` | 全局样式：亮/暗主题变量、响应式布局、组件样式 |
| `data/news.json` | 新闻数据源：按日期组织的各版本新闻内容 |
| `api/` | 服务端 API（Vercel serverless），处理邮件订阅等后端逻辑 |
| `scripts/` | 辅助脚本 |

## 测试命令

```bash
# 运行全部 Playwright 端到端测试
npm test

# 仅 Chromium
npm run test:chromium

# 移动端模拟
npm run test:mobile

# 交互式 UI 模式
npm run test:ui

# 查看测试报告
npm run test:report
```

测试框架：`@playwright/test`，配置位于 `playwright.config.ts`，测试用例位于 `tests/` 目录。

## 关键约束

### 数据文件格式
- 新闻数据存储在 `data/news.json`，按日期 key 组织，每个日期对应一个版本（edition）
- 每条新闻包含标题、摘要、来源、分类、图片等字段
- 修改数据时需保持 JSON 结构一致，避免破坏渲染逻辑

### i18n 规则
- 所有用户可见文本必须通过 `data-i18n` 属性引用 `js/i18n.js` 中的翻译 key
- 新增文本需同时在 `en` 和 `zh` 两个语言对象中添加对应翻译
- 占位符文本使用 `data-i18n-placeholder` 属性
- 语言偏好存储在 `localStorage` 的 `lang` key 中

### 主题
- 主题通过 `data-theme` 属性控制在 `<html>` 元素上
- 支持 `light` 和 `dark` 两个值，CSS 变量定义在 `css/style.css`
- 用户偏好存储在 `localStorage` 的 `theme` key 中

### 认证与订阅
- Supabase 客户端在 `js/auth.js` 中初始化，anon key 硬编码
- 邮件发送通过 Resend 服务，由 `api/` 下的 serverless function 处理
- 用户订阅偏好（语言、是否订阅）存储在 Supabase profiles 表

### 部署
- 部署在 Vercel，配置位于 `vercel.json`
- 本地开发：`npm run serve`（端口 3456，SPA 模式）
