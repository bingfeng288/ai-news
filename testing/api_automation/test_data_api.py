"""
新闻数据接口测试
"""
import pytest
import requests


BASE_URL = "http://localhost:3456"


class TestNewsDataAPI:
    """新闻数据接口测试"""

    def test_get_news_json_success(self, session, base_url):
        """TC-API-008: 获取最新新闻数据"""
        resp = session.get(f"{base_url}/data/news.json")

        assert resp.status_code == 200
        assert "application/json" in resp.headers.get("Content-Type", "")

        data = resp.json()
        assert "featured" in data
        assert "articles" in data
        assert isinstance(data["articles"], list)

    def test_news_featured_structure(self, session, base_url):
        """TC-API-009: featured 文章结构验证"""
        resp = session.get(f"{base_url}/data/news.json")
        data = resp.json()
        featured = data["featured"]

        # 必需字段
        assert "id" in featured
        assert "category" in featured
        assert "image" in featured
        assert "date" in featured
        assert "readTime" in featured
        assert "en" in featured
        assert "zh" in featured

        # 类型验证
        assert isinstance(featured["id"], int)
        assert isinstance(featured["category"], str)
        assert isinstance(featured["image"], str)
        assert isinstance(featured["readTime"], (int, float))

        # 多语言内容
        assert "title" in featured["en"]
        assert "excerpt" in featured["en"]
        assert "content" in featured["en"]
        assert "title" in featured["zh"]
        assert "excerpt" in featured["zh"]
        assert "content" in featured["zh"]

    def test_news_articles_structure(self, session, base_url):
        """TC-API-009: articles 数组结构验证"""
        resp = session.get(f"{base_url}/data/news.json")
        data = resp.json()

        assert len(data["articles"]) > 0

        for article in data["articles"]:
            assert "id" in article
            assert "category" in article
            assert "image" in article
            assert "en" in article
            assert "zh" in article
            assert "title" in article["en"]
            assert "title" in article["zh"]

    def test_news_article_ids_unique(self, session, base_url):
        """文章 ID 唯一性"""
        resp = session.get(f"{base_url}/data/news.json")
        data = resp.json()

        all_ids = [data["featured"]["id"]] + [a["id"] for a in data["articles"]]
        assert len(all_ids) == len(set(all_ids)), "文章 ID 应唯一"

    def test_news_image_urls_valid_format(self, session, base_url):
        """TC-API-010: 图片 URL 格式验证"""
        resp = session.get(f"{base_url}/data/news.json")
        data = resp.json()

        all_articles = [data["featured"]] + data["articles"]
        for article in all_articles:
            image = article["image"]
            assert image.startswith("http"), f"图片 URL 应以 http 开头: {image}"

    def test_news_date_format(self, session, base_url):
        """日期格式验证 (YYYY-MM-DD)"""
        import re
        resp = session.get(f"{base_url}/data/news.json")
        data = resp.json()

        date_pattern = re.compile(r"^\d{4}-\d{2}-\d{2}$")
        featured_date = data["featured"].get("date", "")
        if featured_date:
            assert date_pattern.match(featured_date), f"日期格式错误: {featured_date}"

    def test_news_content_not_empty(self, session, base_url):
        """文章内容非空"""
        resp = session.get(f"{base_url}/data/news.json")
        data = resp.json()

        featured = data["featured"]
        assert len(featured["en"]["title"]) > 0
        assert len(featured["en"]["content"]) > 0
        assert len(featured["zh"]["title"]) > 0
        assert len(featured["zh"]["content"]) > 0


class TestArchiveAPI:
    """历史数据接口测试"""

    def test_get_archive_index(self, session, base_url):
        """TC-API-011: 获取历史索引"""
        resp = session.get(f"{base_url}/data/archive/index.json")

        # 文件可能不存在（404）或存在（200）
        if resp.status_code == 200:
            data = resp.json()
            assert isinstance(data, list)
            for item in data:
                assert "date" in item
                assert "count" in item

    def test_get_archive_nonexistent_date(self, session, base_url):
        """TC-API-013: 获取不存在的日期版本

        静态服务器（serve -s）对未知路径返回 SPA fallback（index.html, 200），
        而非 404；核心断言是不应返回一份有效的归档 JSON 数据。
        """
        resp = session.get(f"{base_url}/data/archive/9999-99-99.json")
        if resp.status_code == 404:
            return
        assert "text/html" in resp.headers.get("Content-Type", ""), \
            "未知归档路径应回退到 SPA 入口页，而非返回数据 JSON"

    def test_archive_data_structure_matches_news(self, session, base_url):
        """TC-API-012: 历史版本数据结构与 news.json 一致"""
        # 先获取索引
        index_resp = session.get(f"{base_url}/data/archive/index.json")
        if index_resp.status_code != 200:
            pytest.skip("无历史版本数据")

        editions = index_resp.json()
        if not editions:
            pytest.skip("历史版本列表为空")

        # 获取第一个版本
        date = editions[0]["date"]
        resp = session.get(f"{base_url}/data/archive/{date}.json")
        assert resp.status_code == 200

        data = resp.json()
        assert "featured" in data
        assert "articles" in data


class TestSecurityHeaders:
    """安全相关检查"""

    def test_no_server_version_leak(self, session, base_url):
        """TC-API-017: 不泄露服务器版本"""
        resp = session.get(f"{base_url}/data/news.json")
        server = resp.headers.get("Server", "")
        # 不应包含详细版本号
        assert "Apache/2" not in server
        assert "nginx/1" not in server

    def test_content_type_json(self, session, base_url):
        """TC-API-015: JSON 响应 Content-Type 正确"""
        resp = session.get(f"{base_url}/data/news.json")
        content_type = resp.headers.get("Content-Type", "")
        assert "application/json" in content_type

    def test_no_sensitive_data_in_response(self, session, base_url):
        """TC-API-017: 响应不包含敏感信息"""
        resp = session.get(f"{base_url}/data/news.json")
        text = resp.text.lower()
        assert "password" not in text
        assert "secret" not in text
        assert "api_key" not in text
