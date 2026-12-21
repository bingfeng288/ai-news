"""
响应式布局测试
"""
import pytest
from playwright.sync_api import Page, expect


class TestResponsive:
    """响应式布局测试"""

    def test_mobile_nav_links_hidden(self, mobile_page: Page):
        """TC-FUNC-030: 移动端导航链接默认隐藏"""
        page = mobile_page
        nav_links = page.locator(".nav-links")
        # 移动端导航链接应不可见（没有 mobile-open 类）
        expect(nav_links).not_to_have_class("nav-links mobile-open")

    def test_mobile_hamburger_visible(self, mobile_page: Page):
        """移动端汉堡菜单可见"""
        page = mobile_page
        expect(page.locator("#mobile-menu")).to_be_visible()

    def test_mobile_single_column_grid(self, mobile_page: Page):
        """移动端新闻网格为单列"""
        page = mobile_page
        news_grid = page.locator("#news-grid")
        grid_style = news_grid.evaluate(
            "el => getComputedStyle(el).gridTemplateColumns"
        )
        # 单列布局应只有一个列值
        columns = grid_style.strip().split(" ")
        assert len(columns) == 1, f"移动端应为单列，实际: {grid_style}"

    def test_mobile_no_horizontal_overflow(self, mobile_page: Page):
        """移动端无水平溢出"""
        page = mobile_page
        overflow = page.evaluate("""
            () => document.documentElement.scrollWidth <= document.documentElement.clientWidth
        """)
        assert overflow, "页面不应有水平溢出"

    def test_mobile_hero_readable(self, mobile_page: Page):
        """移动端 Hero 区域可读"""
        page = mobile_page
        hero_title = page.locator(".hero-title")
        expect(hero_title).to_be_visible()

        # 字体大小合理
        font_size = hero_title.evaluate("el => parseFloat(getComputedStyle(el).fontSize)")
        assert font_size >= 16, f"标题字体应 >= 16px，实际: {font_size}px"

    def test_tablet_layout(self, browser):
        """平板布局测试"""
        context = browser.new_context(viewport={"width": 768, "height": 1024})
        page = context.new_page()
        page.goto("http://localhost:3456")
        page.wait_for_selector(".hero-card", timeout=10000)

        # 平板应显示导航链接
        nav_links = page.locator(".nav-links")
        expect(nav_links).to_be_visible()

        # 新闻网格应为两列
        news_grid = page.locator("#news-grid")
        grid_style = news_grid.evaluate(
            "el => getComputedStyle(el).gridTemplateColumns"
        )
        columns = [c for c in grid_style.strip().split(" ") if c]
        assert len(columns) >= 2, f"平板应至少两列，实际: {grid_style}"

        context.close()

    def test_desktop_full_layout(self, page: Page):
        """桌面端完整布局"""
        # 导航链接可见
        expect(page.locator(".nav-links")).to_be_visible()

        # 汉堡菜单隐藏
        expect(page.locator("#mobile-menu")).to_be_hidden()

        # 新闻网格多列
        news_grid = page.locator("#news-grid")
        grid_style = news_grid.evaluate(
            "el => getComputedStyle(el).gridTemplateColumns"
        )
        columns = [c for c in grid_style.strip().split(" ") if c]
        assert len(columns) >= 2, f"桌面端应多列显示，实际: {grid_style}"

    def test_touch_target_size_mobile(self, mobile_page: Page):
        """移动端触摸目标大小"""
        page = mobile_page
        # 检查主题切换按钮大小
        theme_btn = page.locator("#theme-toggle")
        box = theme_btn.bounding_box()
        if box:
            assert box["width"] >= 32, f"触摸目标宽度应 >= 32px，实际: {box['width']}px"
            assert box["height"] >= 32, f"触摸目标高度应 >= 32px，实际: {box['height']}px"
