"""
Newsletter API 接口测试
注意：此接口部署在 Vercel Serverless，本地静态服务器无法提供。
设置 DEPLOY_URL 环境变量后才会对部署环境执行；未设置则整类跳过。
其中 test_valid_token_success 会真实触发邮件发送，还需 CRON_SECRET。
"""
import pytest
import requests
import os


# 部署环境 URL：必须显式设置，避免本地误跑打到生产
DEPLOY_URL = os.environ.get("DEPLOY_URL", "")
CRON_SECRET = os.environ.get("CRON_SECRET", "")


@pytest.mark.skipif(
    not DEPLOY_URL,
    reason="需要设置 DEPLOY_URL 环境变量指向部署环境"
)
class TestNewsletterAPI:
    """Newsletter 发送接口测试（401 类用例只验证鉴权拒绝，无副作用）"""

    def test_no_auth_returns_401(self):
        """TC-API-001: 无认证请求被拒绝"""
        resp = requests.post(f"{DEPLOY_URL}/api/send-newsletter")
        assert resp.status_code == 401
        data = resp.json()
        assert data["error"] == "Unauthorized"

    def test_invalid_token_returns_401(self):
        """TC-API-002: 错误 Token 被拒绝"""
        resp = requests.post(
            f"{DEPLOY_URL}/api/send-newsletter",
            headers={"Authorization": "Bearer invalid_token_123"}
        )
        assert resp.status_code == 401
        data = resp.json()
        assert data["error"] == "Unauthorized"

    @pytest.mark.skipif(
        not CRON_SECRET,
        reason="需要设置 CRON_SECRET 环境变量（会真实触发邮件发送）"
    )
    def test_valid_token_success(self):
        """TC-API-003/004: 正确 Token 请求成功"""
        resp = requests.post(
            f"{DEPLOY_URL}/api/send-newsletter",
            headers={"Authorization": f"Bearer {CRON_SECRET}"}
        )
        assert resp.status_code == 200
        data = resp.json()
        assert "message" in data
        assert "sent" in data

    def test_sql_injection_in_token(self):
        """TC-API-014: SQL 注入防护"""
        resp = requests.post(
            f"{DEPLOY_URL}/api/send-newsletter",
            headers={"Authorization": "Bearer ' OR 1=1 --"}
        )
        assert resp.status_code == 401

    def test_xss_in_token(self):
        """XSS 注入防护"""
        resp = requests.post(
            f"{DEPLOY_URL}/api/send-newsletter",
            headers={"Authorization": "Bearer <script>alert(1)</script>"}
        )
        assert resp.status_code == 401
        # 响应不应包含未转义的脚本
        assert "<script>" not in resp.text


class TestNewsletterAPILocal:
    """本地可执行的 Newsletter 接口逻辑测试（不依赖部署）"""

    def test_news_data_available_for_newsletter(self, session, base_url):
        """Newsletter 所需的新闻数据可获取"""
        resp = session.get(f"{base_url}/data/news.json")
        assert resp.status_code == 200

        data = resp.json()
        # Newsletter 需要 featured + articles
        assert "featured" in data
        assert "articles" in data

        # 至少能组装 1 篇文章
        articles = [data["featured"]] + data["articles"]
        assert len(articles) >= 1

        # 每篇文章有 en/zh 内容（Newsletter 需要）
        for article in articles[:6]:
            assert "en" in article
            assert "title" in article["en"]
            assert "excerpt" in article["en"]

    def test_email_html_rendering_data(self, session, base_url):
        """验证邮件渲染所需数据完整"""
        resp = session.get(f"{base_url}/data/news.json")
        data = resp.json()

        articles = [data["featured"]] + data["articles"]
        date = data["featured"]["date"]

        # 日期用于邮件标题
        assert date, "邮件标题需要日期"

        # 前6篇文章数据完整
        for article in articles[:6]:
            for lang in ["en", "zh"]:
                content = article.get(lang, {})
                assert content.get("title"), f"文章 {article['id']} 缺少 {lang} 标题"
                assert content.get("excerpt"), f"文章 {article['id']} 缺少 {lang} 摘要"
