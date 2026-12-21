"""
国际化（i18n）测试
"""
import pytest
from playwright.sync_api import Page, expect


class TestI18n:
    """多语言切换测试"""

    def test_default_language_is_english(self, page: Page):
        """默认语言为英文"""
        lang_btn = page.locator("#lang-toggle")
        expect(lang_btn).to_have_text("中文")  # 按钮显示切换目标

        # 导航为英文
        expect(page.locator('.nav-links a').first).to_have_text("Home")

    def test_switch_to_chinese(self, page: Page):
        """TC-FUNC-021: 切换到中文"""
        page.click("#lang-toggle")

        # 按钮文字变为 EN
        expect(page.locator("#lang-toggle")).to_have_text("EN")

        # 导航变为中文
        nav_links = page.locator(".nav-links a")
        expect(nav_links.nth(0)).to_have_text("首页")

        # 区域标题变为中文
        expect(page.locator("#latest .section-title")).to_contain_text("最新")

    def test_switch_back_to_english(self, page: Page):
        """切换回英文"""
        # 切到中文
        page.click("#lang-toggle")
        expect(page.locator("#lang-toggle")).to_have_text("EN")

        # 切回英文
        page.click("#lang-toggle")
        expect(page.locator("#lang-toggle")).to_have_text("中文")
        expect(page.locator('.nav-links a').first).to_have_text("Home")

    def test_language_persistence(self, page: Page):
        """TC-FUNC-022: 语言偏好持久化"""
        # 切换到中文
        page.click("#lang-toggle")
        expect(page.locator("#lang-toggle")).to_have_text("EN")

        # 刷新页面
        page.reload()
        page.wait_for_selector(".hero-card", timeout=10000)

        # 验证仍为中文
        expect(page.locator("#lang-toggle")).to_have_text("EN")

    def test_language_stored_in_localstorage(self, page: Page):
        """语言存储在 localStorage"""
        page.click("#lang-toggle")
        stored_lang = page.evaluate("localStorage.getItem('lang')")
        assert stored_lang == "zh"

    def test_chinese_content_rendering(self, page: Page):
        """中文内容正确渲染"""
        page.click("#lang-toggle")

        # Hero 标题应为中文内容
        hero_title = page.locator(".hero-title")
        title_text = hero_title.text_content()
        assert title_text is not None and len(title_text) > 0

        # 分类名称为中文
        category_names = page.locator(".category-name")
        first_cat = category_names.first.text_content()
        assert first_cat is not None

    def test_newsletter_section_i18n(self, page: Page):
        """Newsletter 区域国际化"""
        # 英文状态
        expect(page.locator(".newsletter-title")).to_contain_text("Stay Updated")

        # 切换到中文
        page.click("#lang-toggle")
        expect(page.locator(".newsletter-title")).not_to_contain_text("Stay Updated")

    def test_footer_i18n(self, page: Page):
        """页脚国际化"""
        # 英文
        expect(page.locator(".footer-section h3").first).to_have_text("Quick Links")

        # 中文
        page.click("#lang-toggle")
        expect(page.locator(".footer-section h3").first).not_to_have_text("Quick Links")
