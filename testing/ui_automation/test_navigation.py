"""
导航与路由测试
"""
import pytest
from playwright.sync_api import Page, expect


class TestNavigation:
    """导航系统测试"""

    def test_navigate_to_article_detail(self, page: Page):
        """TC-FUNC-006: 点击文章进入详情页"""
        # 点击第一张新闻卡片
        first_card = page.locator(".news-card").first
        first_card.click()

        # 验证 URL hash 变化
        page.wait_for_url("**/#/article/*")
        assert "#/article/" in page.url

        # 验证详情页显示
        detail_page = page.locator("#detail-page")
        expect(detail_page).to_be_visible()

        # 首页内容隐藏
        home_sections = page.locator("#home-sections")
        expect(home_sections).to_be_hidden()

    def test_article_detail_content(self, page: Page):
        """TC-FUNC-007: 文章详情页内容完整性"""
        page.locator(".news-card").first.click()
        page.wait_for_selector(".detail-container")

        # 验证各元素
        expect(page.locator(".detail-back")).to_be_visible()
        expect(page.locator(".detail-category")).to_be_visible()
        expect(page.locator(".detail-hero-image img")).to_be_visible()
        expect(page.locator(".detail-title")).not_to_be_empty()
        expect(page.locator(".detail-meta")).to_be_visible()
        expect(page.locator(".detail-content")).not_to_be_empty()

    def test_back_to_home_from_detail(self, page: Page):
        """TC-FUNC-008: 从详情页返回首页"""
        # 进入详情页
        page.locator(".news-card").first.click()
        page.wait_for_selector(".detail-container")

        # 点击返回
        page.locator(".detail-back").click()

        # 验证首页恢复
        expect(page.locator("#home-sections")).to_be_visible()
        expect(page.locator("#detail-page")).to_be_hidden()

    def test_navigate_to_history_page(self, page: Page):
        """TC-FUNC-012: 历史页面导航"""
        page.click('.nav-links a[href="#/history"]')
        page.wait_for_selector(".history-page")

        # 验证历史页面显示
        expect(page.locator("#history-page")).to_be_visible()
        expect(page.locator("#home-sections")).to_be_hidden()

        # 验证包含历史版本和阅读记录区域
        expect(page.locator(".history-section").first).to_be_visible()

    def test_related_articles_in_detail(self, page: Page):
        """TC-FUNC-009: 相关文章推荐"""
        page.locator(".news-card").first.click()
        page.wait_for_selector(".detail-container")

        # 检查是否有相关文章（取决于数据）
        related = page.locator(".detail-related")
        if related.count() > 0:
            expect(page.locator(".detail-related-title")).to_contain_text("Related")
            related_cards = page.locator(".detail-related-card")
            assert related_cards.count() <= 3

    def test_hash_routing_direct_access(self, page: Page):
        """直接通过 URL hash 访问文章"""
        # 先获取第一篇文章的 ID
        page.goto("http://localhost:3456/#/article/1")
        page.wait_for_selector(".detail-container", timeout=10000)
        expect(page.locator(".detail-title")).to_be_visible()

    def test_mobile_menu_toggle(self, mobile_page: Page):
        """TC-FUNC-013: 移动端菜单切换"""
        page = mobile_page

        # 汉堡菜单按钮可见
        menu_btn = page.locator("#mobile-menu")
        expect(menu_btn).to_be_visible()

        # 点击展开
        menu_btn.click()
        nav_links = page.locator(".nav-links")
        expect(nav_links).to_have_class("nav-links mobile-open")

        # 点击链接后关闭
        page.locator(".nav-links a").first.click()
        page.wait_for_timeout(300)

    def test_edition_viewing(self, page: Page):
        """TC-FUNC-027: 查看历史版本"""
        # 进入历史页面
        page.click('.nav-links a[href="#/history"]')
        page.wait_for_selector(".history-page")

        # 如果有历史版本，点击查看
        edition_cards = page.locator(".edition-card")
        if edition_cards.count() > 0:
            edition_cards.first.click()
            page.wait_for_timeout(1000)
            # 应显示版本横幅
            banner = page.locator(".edition-banner")
            expect(banner).to_be_visible()
