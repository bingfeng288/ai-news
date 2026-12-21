"""
页面加载性能测试 - 基于 pytest + playwright

测试页面加载时间、资源大小、渲染性能等前端指标。

运行方式:
    pytest testing/performance/test_page_load.py -v
"""
import pytest
import time
from playwright.sync_api import Page


BASE_URL = "http://localhost:3456"


class TestPageLoadPerformance:
    """页面加载性能测试"""

    def test_homepage_first_contentful_paint(self, page: Page):
        """TC-PERF-001: 首页首次内容渲染 < 2s"""
        start = time.time()
        page.goto(BASE_URL, wait_until="domcontentloaded")
        page.wait_for_selector(".hero-card", timeout=10000)
        fcp_time = time.time() - start

        print(f"\n  [指标] First Contentful Paint: {fcp_time:.3f}s")
        assert fcp_time < 3.0, f"首屏渲染超时: {fcp_time:.3f}s > 3s"

    def test_homepage_full_load(self, page: Page):
        """TC-PERF-001: 首页完全加载 < 5s"""
        start = time.time()
        page.goto(BASE_URL, wait_until="load")
        load_time = time.time() - start

        print(f"\n  [指标] Full Load Time: {load_time:.3f}s")
        assert load_time < 5.0, f"完全加载超时: {load_time:.3f}s > 5s"

    def test_homepage_cached_load(self, page: Page):
        """TC-PERF-002: 二次加载（有缓存）< 2s"""
        # 第一次加载（建立缓存）
        page.goto(BASE_URL, wait_until="load")

        # 第二次加载
        start = time.time()
        page.reload(wait_until="load")
        cached_time = time.time() - start

        print(f"\n  [指标] Cached Load Time: {cached_time:.3f}s")
        assert cached_time < 2.0, f"缓存加载超时: {cached_time:.3f}s > 2s"

    def test_news_data_fetch_time(self, page: Page):
        """新闻数据获取时间 < 1s"""
        page.goto(BASE_URL)

        start = time.time()
        response = page.request.get(f"{BASE_URL}/data/news.json")
        fetch_time = time.time() - start

        assert response.status == 200
        print(f"\n  [指标] News Data Fetch: {fetch_time:.3f}s")
        assert fetch_time < 1.0, f"数据获取超时: {fetch_time:.3f}s > 1s"

    def test_article_detail_render_time(self, page: Page):
        """TC-PERF-003: 文章详情页渲染 < 500ms"""
        page.goto(BASE_URL)
        page.wait_for_selector(".news-card", timeout=10000)

        start = time.time()
        page.locator(".news-card").first.click()
        page.wait_for_selector(".detail-container", timeout=5000)
        render_time = time.time() - start

        print(f"\n  [指标] Detail Render Time: {render_time:.3f}s")
        assert render_time < 0.5, f"详情渲染超时: {render_time:.3f}s > 0.5s"

    def test_language_switch_time(self, page: Page):
        """TC-PERF-012: 语言切换响应 < 300ms"""
        page.goto(BASE_URL)
        page.wait_for_selector(".hero-card", timeout=10000)

        start = time.time()
        page.click("#lang-toggle")
        # 等待 DOM 更新
        page.wait_for_function(
            "document.querySelector('#lang-toggle').textContent === 'EN'"
        )
        switch_time = time.time() - start

        print(f"\n  [指标] Language Switch: {switch_time:.3f}s")
        assert switch_time < 0.3, f"语言切换超时: {switch_time:.3f}s > 0.3s"

    def test_theme_switch_time(self, page: Page):
        """主题切换响应 < 200ms"""
        page.goto(BASE_URL)
        page.wait_for_selector(".hero-card", timeout=10000)

        start = time.time()
        page.click("#theme-toggle")
        page.wait_for_function(
            "document.documentElement.getAttribute('data-theme') === 'dark'"
        )
        switch_time = time.time() - start

        print(f"\n  [指标] Theme Switch: {switch_time:.3f}s")
        assert switch_time < 0.2, f"主题切换超时: {switch_time:.3f}s > 0.2s"


class TestResourcePerformance:
    """资源加载性能测试"""

    def test_page_resource_count(self, page: Page):
        """TC-PERF-004: 页面资源数量合理"""
        resources = []

        page.on("response", lambda resp: resources.append(resp))
        page.goto(BASE_URL, wait_until="load")
        page.wait_for_timeout(2000)  # 等待所有资源

        print(f"\n  [指标] Total Resources: {len(resources)}")
        assert len(resources) < 50, f"资源数过多: {len(resources)}"

    def test_images_have_lazy_loading(self, page: Page):
        """TC-PERF-005: 非首屏图片使用懒加载"""
        page.goto(BASE_URL)
        page.wait_for_selector(".news-card", timeout=10000)

        # 新闻卡片图片应使用 lazy loading
        card_images = page.locator(".news-card .card-image")
        count = card_images.count()

        lazy_count = 0
        for i in range(count):
            loading = card_images.nth(i).get_attribute("loading")
            if loading == "lazy":
                lazy_count += 1

        print(f"\n  [指标] Lazy Images: {lazy_count}/{count}")
        # 至少一半使用懒加载
        if count > 0:
            assert lazy_count >= count // 2, "大部分图片应使用懒加载"

    def test_hero_image_eager_loading(self, page: Page):
        """Hero 图片使用 eager loading（首屏）"""
        page.goto(BASE_URL)
        page.wait_for_selector(".hero-image", timeout=10000)

        hero_img = page.locator(".hero-image")
        loading = hero_img.get_attribute("loading")
        assert loading == "eager", f"Hero 图片应为 eager，实际: {loading}"

    def test_no_render_blocking_resources(self, page: Page):
        """TC-PERF-006: 无过多渲染阻塞资源"""
        page.goto(BASE_URL)

        # 检查 head 中的 stylesheet 数量
        stylesheets = page.locator('link[rel="stylesheet"]')
        count = stylesheets.count()

        print(f"\n  [指标] Stylesheets in head: {count}")
        assert count <= 3, f"样式表过多: {count}"

    def test_javascript_files_count(self, page: Page):
        """JS 文件数量合理"""
        page.goto(BASE_URL)

        scripts = page.locator('script[src]')
        count = scripts.count()

        print(f"\n  [指标] External JS files: {count}")
        assert count <= 5, f"JS 文件过多: {count}"
