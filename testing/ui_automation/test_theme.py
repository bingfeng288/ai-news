"""
主题切换测试
"""
import pytest
from playwright.sync_api import Page, expect


class TestTheme:
    """主题切换功能测试"""

    def test_default_theme_is_light(self, page: Page):
        """默认主题为亮色"""
        theme = page.locator("html").get_attribute("data-theme")
        assert theme == "light"

    def test_toggle_to_dark_mode(self, page: Page):
        """TC-FUNC-023: 切换到暗色模式"""
        page.click("#theme-toggle")

        theme = page.locator("html").get_attribute("data-theme")
        assert theme == "dark"

    def test_toggle_back_to_light_mode(self, page: Page):
        """切换回亮色模式"""
        # 先切到暗色
        page.click("#theme-toggle")
        assert page.locator("html").get_attribute("data-theme") == "dark"

        # 再切回亮色
        page.click("#theme-toggle")
        assert page.locator("html").get_attribute("data-theme") == "light"

    def test_theme_persistence(self, page: Page):
        """TC-FUNC-024: 主题偏好持久化"""
        # 切换到暗色
        page.click("#theme-toggle")
        assert page.locator("html").get_attribute("data-theme") == "dark"

        # 刷新页面
        page.reload()
        page.wait_for_selector(".hero-card", timeout=10000)

        # 验证仍为暗色
        theme = page.locator("html").get_attribute("data-theme")
        assert theme == "dark"

    def test_theme_icon_changes(self, page: Page):
        """主题图标随模式变化"""
        # 亮色模式 - 月亮图标 (path with d starting with M21)
        theme_btn = page.locator("#theme-toggle")
        initial_svg = theme_btn.inner_html()
        assert "M21 12.79" in initial_svg  # 月亮 path

        # 切换到暗色
        page.click("#theme-toggle")

        # 暗色模式 - 太阳图标 (circle)
        new_svg = theme_btn.inner_html()
        assert "circle" in new_svg

    def test_theme_stored_in_localstorage(self, page: Page):
        """主题存储在 localStorage"""
        page.click("#theme-toggle")

        stored_theme = page.evaluate("localStorage.getItem('theme')")
        assert stored_theme == "dark"
