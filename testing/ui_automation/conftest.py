"""
AI News UI 自动化测试 - pytest + playwright 配置
"""
import pytest
from playwright.sync_api import Page, expect


BASE_URL = "http://localhost:3456"


@pytest.fixture(scope="session")
def browser_context_args(browser_context_args):
    """配置浏览器上下文"""
    return {
        **browser_context_args,
        "viewport": {"width": 1280, "height": 720},
        "locale": "en-US",
    }


@pytest.fixture(autouse=True)
def navigate_home(page: Page):
    """每个测试前导航到首页并等待加载"""
    page.goto(BASE_URL)
    page.wait_for_selector(".hero-card", timeout=10000)
    yield


@pytest.fixture
def mobile_page(browser):
    """创建移动端视口页面"""
    context = browser.new_context(
        viewport={"width": 375, "height": 667},
        user_agent="Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X)",
    )
    page = context.new_page()
    page.goto(BASE_URL)
    page.wait_for_selector(".hero-card", timeout=10000)
    yield page
    context.close()
