"""
AI News 性能测试脚本 - 基于 Locust

使用方法:
    # Web UI 模式 (http://localhost:8089)
    locust -f testing/performance/locustfile.py --host=http://localhost:3456

    # 无头模式 - 50并发，持续5分钟
    locust -f testing/performance/locustfile.py --host=http://localhost:3456 \
        --headless -u 50 -r 10 -t 5m

    # 压力测试 - 逐步增加到200并发
    locust -f testing/performance/locustfile.py --host=http://localhost:3456 \
        --headless -u 200 -r 20 -t 10m

    # 生成 HTML 报告
    locust -f testing/performance/locustfile.py --host=http://localhost:3456 \
        --headless -u 100 -r 10 -t 5m --html=testing/performance/report.html
"""
from locust import HttpUser, task, between, events
from locust.runners import MasterRunner
import time


class AINewsUser(HttpUser):
    """模拟普通用户浏览 AI News 网站"""

    # 用户行为间隔：1-3秒（模拟真实浏览）
    wait_time = between(1, 3)

    def on_start(self):
        """用户启动时执行"""
        self.article_ids = []

    @task(5)
    def visit_homepage(self):
        """TC-PERF-007: 访问首页（权重最高）"""
        with self.client.get(
            "/",
            name="/ (Homepage)",
            catch_response=True
        ) as response:
            if response.status_code == 200:
                if "AI News" in response.text:
                    response.success()
                else:
                    response.failure("页面内容异常：未找到 AI News 标识")
            else:
                response.failure(f"状态码异常: {response.status_code}")

    @task(8)
    def fetch_news_data(self):
        """TC-PERF-008: 获取新闻数据（最频繁的请求）"""
        with self.client.get(
            "/data/news.json",
            name="/data/news.json",
            catch_response=True
        ) as response:
            if response.status_code == 200:
                try:
                    data = response.json()
                    if "featured" in data and "articles" in data:
                        # 记录文章 ID 供详情页使用
                        self.article_ids = [
                            a["id"] for a in data["articles"][:5]
                        ]
                        response.success()
                    else:
                        response.failure("数据结构异常")
                except Exception as e:
                    response.failure(f"JSON 解析失败: {e}")
            else:
                response.failure(f"状态码: {response.status_code}")

    @task(3)
    def fetch_css(self):
        """获取 CSS 资源"""
        self.client.get("/css/style.css", name="/css/style.css")

    @task(3)
    def fetch_js_app(self):
        """获取 JS 资源"""
        self.client.get("/js/app.js", name="/js/app.js")

    @task(2)
    def fetch_js_i18n(self):
        """获取 i18n 资源"""
        self.client.get("/js/i18n.js", name="/js/i18n.js")

    @task(2)
    def fetch_js_auth(self):
        """获取 auth 资源"""
        self.client.get("/js/auth.js", name="/js/auth.js")

    @task(2)
    def visit_article_detail(self):
        """TC-PERF-003: 模拟访问文章详情（客户端渲染，但验证数据可用）"""
        if self.article_ids:
            article_id = self.article_ids[0]
            # 文章详情是客户端渲染，实际请求的还是 news.json
            self.client.get(
                "/data/news.json",
                name="/data/news.json (Article Detail)",
            )

    @task(1)
    def fetch_archive_index(self):
        """获取历史索引"""
        with self.client.get(
            "/data/archive/index.json",
            name="/data/archive/index.json",
            catch_response=True
        ) as response:
            # 404 也是正常的（可能没有历史数据）
            if response.status_code in [200, 404]:
                response.success()
            else:
                response.failure(f"状态码: {response.status_code}")


class HighConcurrencyUser(HttpUser):
    """高并发压力测试用户 - 仅请求核心接口"""

    wait_time = between(0.5, 1)
    weight = 2  # 更多此类用户

    @task(10)
    def fetch_news_json(self):
        """高频请求新闻数据"""
        self.client.get("/data/news.json", name="/data/news.json (Stress)")

    @task(5)
    def fetch_homepage(self):
        """高频请求首页"""
        self.client.get("/", name="/ (Stress)")


# ===== 自定义事件统计 =====
@events.test_start.add_listener
def on_test_start(environment, **kwargs):
    """测试开始时的日志"""
    print("=" * 60)
    print("AI News 性能测试开始")
    print(f"目标: {environment.host}")
    print("=" * 60)


@events.test_stop.add_listener
def on_test_stop(environment, **kwargs):
    """测试结束时的日志"""
    print("=" * 60)
    print("AI News 性能测试结束")
    print("=" * 60)
