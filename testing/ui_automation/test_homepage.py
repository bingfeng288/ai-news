"""
首页展示测试
"""
import pytest
from playwright.sync_api import Page, expect


class TestHomepage:
    """首页功能测试"""

    def test_page_title(self, page: Page):
        """TC-FUNC-001: 页面标题包含 AI News"""
        expect(page).to_have_title("AI News - Artificial Intelligence News & Insights")

    def test_navbar_visible(self, page: Page):
        """TC-FUNC-010: 导航栏正常显示"""
        navbar = page.locator(".navbar")
        expect(navbar).to_be_visible()

        logo = page.locator(".nav-logo")
        expect(logo).to_be_visible()
        expect(logo).to_contain_text("AI News")

    def test_nav_links_count(self, page: Page):
        """TC-FUNC-010: 导航链接数量为5"""
        nav_links = page.locator(".nav-links a")
        expect(nav_links).to_have_count(5)

    def test_hero_section_display(self, page: Page):
        """TC-FUNC-002: Hero 区域展示"""
        hero_card = page.locator(".hero-card")
        expect(hero_card).to_be_visible()

        hero_title = page.locator(".hero-title")
        expect(hero_title).not_to_be_empty()

        hero_excerpt = page.locator(".hero-excerpt")
        expect(hero_excerpt).not_to_be_empty()

        hero_image = page.locator(".hero-image")
        expect(hero_image).to_be_visible()

        hero_badge = page.locator(".hero-badge")
        expect(hero_badge).to_be_visible()

    def test_news_grid_display(self, page: Page):
        """TC-FUNC-003: 新闻网格展示"""
        section_title = page.locator("#latest .section-title")
        expect(section_title).to_contain_text("Latest AI News")

        news_cards = page.locator(".news-card")
        count = news_cards.count()
        assert count > 0, "应至少显示1张新闻卡片"

        # 验证第一张卡片元素完整
        first_card = news_cards.first
        expect(first_card.locator(".card-title")).not_to_be_empty()
        expect(first_card.locator(".card-excerpt")).not_to_be_empty()
        expect(first_card.locator(".card-image")).to_be_visible()
        expect(first_card.locator(".card-category")).not_to_be_empty()

    def test_categories_section(self, page: Page):
        """TC-FUNC-004: 分类区域展示分类卡片"""
        section_title = page.locator("#categories .section-title")
        expect(section_title).to_contain_text("Browse by Category")

        category_cards = page.locator(".category-card")
        expect(category_cards.first).to_be_visible()
        assert category_cards.count() >= 1

    def test_newsletter_section_not_logged_in(self, page: Page):
        """TC-FUNC-005: 未登录时 Newsletter 区域"""
        newsletter = page.locator(".newsletter")
        expect(newsletter).to_be_visible()

        email_input = page.locator(".newsletter-input")
        expect(email_input).to_be_visible()

        subscribe_btn = page.locator(".newsletter-btn")
        expect(subscribe_btn).to_contain_text("Subscribe")

    def test_footer_display(self, page: Page):
        """页脚正常显示"""
        footer = page.locator(".footer")
        expect(footer).to_be_visible()

        footer_brand = page.locator(".footer-brand")
        expect(footer_brand).to_be_visible()

        footer_sections = page.locator(".footer-section")
        expect(footer_sections).to_have_count(3)

    def test_navbar_scroll_shadow(self, page: Page):
        """TC-FUNC-011: 导航栏滚动阴影效果"""
        navbar = page.locator(".navbar")

        # 初始无阴影
        expect(navbar).to_have_css("box-shadow", "none")

        # 滚动后出现阴影
        page.evaluate("window.scrollTo(0, 100)")
        page.wait_for_timeout(300)

        box_shadow = navbar.evaluate("el => getComputedStyle(el).boxShadow")
        assert box_shadow != "none", "滚动后应有阴影效果"
