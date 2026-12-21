# AI News 接口测试用例

## 1. Newsletter API (`/api/send-newsletter`)

### TC-API-001: 无认证请求被拒绝

| 项目 | 内容 |
|------|------|
| 用例ID | TC-API-001 |
| 接口 | POST /api/send-newsletter |
| 优先级 | P0 |
| 前置条件 | 服务正常运行 |
| 请求参数 | 无 Authorization Header |
| 预期结果 | HTTP 401，响应体 `{"error": "Unauthorized"}` |
| 实际结果 | - |
| 状态 | 待执行 |

### TC-API-002: 错误 Token 被拒绝

| 项目 | 内容 |
|------|------|
| 用例ID | TC-API-002 |
| 接口 | POST /api/send-newsletter |
| 优先级 | P0 |
| 前置条件 | 服务正常运行 |
| 请求参数 | Authorization: Bearer invalid_token_123 |
| 预期结果 | HTTP 401，响应体 `{"error": "Unauthorized"}` |
| 实际结果 | - |
| 状态 | 待执行 |

### TC-API-003: 正确 Token 无订阅者

| 项目 | 内容 |
|------|------|
| 用例ID | TC-API-003 |
| 接口 | POST /api/send-newsletter |
| 优先级 | P0 |
| 前置条件 | 正确 CRON_SECRET，数据库无订阅者 |
| 请求参数 | Authorization: Bearer {CRON_SECRET} |
| 预期结果 | HTTP 200，响应体 `{"message": "No subscribers", "sent": 0}` |
| 实际结果 | - |
| 状态 | 待执行 |

### TC-API-004: 正确 Token 有订阅者

| 项目 | 内容 |
|------|------|
| 用例ID | TC-API-004 |
| 接口 | POST /api/send-newsletter |
| 优先级 | P0 |
| 前置条件 | 正确 CRON_SECRET，数据库有已订阅用户 |
| 请求参数 | Authorization: Bearer {CRON_SECRET} |
| 预期结果 | HTTP 200，响应体包含 `message: "Newsletter sent"`，`sent >= 1` |
| 实际结果 | - |
| 状态 | 待执行 |

### TC-API-005: GET 方法不允许

| 项目 | 内容 |
|------|------|
| 用例ID | TC-API-005 |
| 接口 | GET /api/send-newsletter |
| 优先级 | P1 |
| 前置条件 | 服务正常运行 |
| 请求参数 | 使用 GET 方法 |
| 预期结果 | HTTP 405 或 404（方法不允许） |
| 实际结果 | - |
| 状态 | 待执行 |

### TC-API-006: Supabase 连接异常

| 项目 | 内容 |
|------|------|
| 用例ID | TC-API-006 |
| 接口 | POST /api/send-newsletter |
| 优先级 | P1 |
| 前置条件 | SUPABASE_URL 配置错误 |
| 请求参数 | Authorization: Bearer {CRON_SECRET} |
| 预期结果 | HTTP 500，响应体包含 error 字段 |
| 实际结果 | - |
| 状态 | 待执行 |

### TC-API-007: news.json 文件不存在

| 项目 | 内容 |
|------|------|
| 用例ID | TC-API-007 |
| 接口 | POST /api/send-newsletter |
| 优先级 | P1 |
| 前置条件 | data/news.json 文件被移除 |
| 请求参数 | Authorization: Bearer {CRON_SECRET} |
| 预期结果 | HTTP 500，返回文件读取错误信息 |
| 实际结果 | - |
| 状态 | 待执行 |

## 2. 新闻数据接口 (`/data/news.json`)

### TC-API-008: 获取最新新闻数据

| 项目 | 内容 |
|------|------|
| 用例ID | TC-API-008 |
| 接口 | GET /data/news.json |
| 优先级 | P0 |
| 前置条件 | 文件存在 |
| 请求参数 | 无 |
| 预期结果 | 1. HTTP 200<br>2. Content-Type: application/json<br>3. 包含 featured 对象<br>4. 包含 articles 数组<br>5. featured 包含 id, image, date, readTime, en, zh 字段 |
| 实际结果 | - |
| 状态 | 待执行 |

### TC-API-009: 新闻数据结构验证

| 项目 | 内容 |
|------|------|
| 用例ID | TC-API-009 |
| 接口 | GET /data/news.json |
| 优先级 | P0 |
| 前置条件 | 文件存在 |
| 请求参数 | 无 |
| 预期结果 | 每篇文章包含：<br>- id (number)<br>- category (string)<br>- image (string, valid URL)<br>- date (string, YYYY-MM-DD)<br>- readTime (number)<br>- timeAgo (number)<br>- en.title (string)<br>- en.excerpt (string)<br>- en.content (string)<br>- zh.title (string)<br>- zh.excerpt (string)<br>- zh.content (string) |
| 实际结果 | - |
| 状态 | 待执行 |

### TC-API-010: 新闻图片 URL 有效性

| 项目 | 内容 |
|------|------|
| 用例ID | TC-API-010 |
| 接口 | GET /data/news.json |
| 优先级 | P1 |
| 前置条件 | 文件存在 |
| 请求参数 | 无 |
| 预期结果 | 所有 image 字段的 URL 可访问（HTTP 200） |
| 实际结果 | - |
| 状态 | 待执行 |

## 3. 历史数据接口

### TC-API-011: 获取历史索引

| 项目 | 内容 |
|------|------|
| 用例ID | TC-API-011 |
| 接口 | GET /data/archive/index.json |
| 优先级 | P1 |
| 前置条件 | 文件存在 |
| 请求参数 | 无 |
| 预期结果 | 1. HTTP 200<br>2. 返回 JSON 数组<br>3. 每项包含 date (string) 和 count (number) |
| 实际结果 | - |
| 状态 | 待执行 |

### TC-API-012: 获取指定日期版本

| 项目 | 内容 |
|------|------|
| 用例ID | TC-API-012 |
| 接口 | GET /data/archive/{date}.json |
| 优先级 | P1 |
| 前置条件 | 对应日期文件存在 |
| 请求参数 | date = 索引中存在的日期 |
| 预期结果 | 1. HTTP 200<br>2. 数据结构与 news.json 一致 |
| 实际结果 | - |
| 状态 | 待执行 |

### TC-API-013: 获取不存在的日期版本

| 项目 | 内容 |
|------|------|
| 用例ID | TC-API-013 |
| 接口 | GET /data/archive/9999-99-99.json |
| 优先级 | P2 |
| 前置条件 | 文件不存在 |
| 请求参数 | date = 9999-99-99 |
| 预期结果 | HTTP 404 |
| 实际结果 | - |
| 状态 | 待执行 |

## 4. 安全性测试

### TC-API-014: SQL 注入防护

| 项目 | 内容 |
|------|------|
| 用例ID | TC-API-014 |
| 接口 | POST /api/send-newsletter |
| 优先级 | P0 |
| 前置条件 | 服务正常运行 |
| 请求参数 | Authorization: Bearer ' OR 1=1 -- |
| 预期结果 | HTTP 401，不泄露数据 |
| 实际结果 | - |
| 状态 | 待执行 |

### TC-API-015: XSS 注入防护

| 项目 | 内容 |
|------|------|
| 用例ID | TC-API-015 |
| 接口 | GET /data/news.json |
| 优先级 | P1 |
| 前置条件 | 检查响应头 |
| 请求参数 | 无 |
| 预期结果 | 响应头包含适当的 Content-Type，无 XSS 执行风险 |
| 实际结果 | - |
| 状态 | 待执行 |

### TC-API-016: CORS 配置检查

| 项目 | 内容 |
|------|------|
| 用例ID | TC-API-016 |
| 接口 | ALL |
| 优先级 | P1 |
| 前置条件 | 服务正常运行 |
| 请求参数 | Origin: http://evil.com |
| 预期结果 | 不返回 Access-Control-Allow-Origin: * 或 evil.com |
| 实际结果 | - |
| 状态 | 待执行 |

### TC-API-017: 敏感信息泄露检查

| 项目 | 内容 |
|------|------|
| 用例ID | TC-API-017 |
| 接口 | ALL |
| 优先级 | P0 |
| 前置条件 | 服务正常运行 |
| 请求参数 | 触发错误 |
| 预期结果 | 错误响应不暴露堆栈跟踪、环境变量、内部路径 |
| 实际结果 | - |
| 状态 | 待执行 |

## 5. 幂等性与并发

### TC-API-018: Newsletter 重复调用

| 项目 | 内容 |
|------|------|
| 用例ID | TC-API-018 |
| 接口 | POST /api/send-newsletter |
| 优先级 | P2 |
| 前置条件 | 正确认证 |
| 请求参数 | 连续调用 2 次 |
| 预期结果 | 两次均返回 200，邮件可能重复发送（需确认业务是否允许） |
| 实际结果 | - |
| 状态 | 待执行 |

### TC-API-019: 并发请求新闻数据

| 项目 | 内容 |
|------|------|
| 用例ID | TC-API-019 |
| 接口 | GET /data/news.json |
| 优先级 | P2 |
| 前置条件 | 服务正常运行 |
| 请求参数 | 50 个并发请求 |
| 预期结果 | 所有请求均返回 200，数据一致 |
| 实际结果 | - |
| 状态 | 待执行 |
