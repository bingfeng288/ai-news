"""
AI News 接口自动化测试 - 配置
"""
import pytest
import requests


BASE_URL = "http://localhost:3456"


@pytest.fixture(scope="session")
def session():
    """创建 requests session"""
    s = requests.Session()
    s.headers.update({
        "User-Agent": "AI-News-Test/1.0",
    })
    yield s
    s.close()


@pytest.fixture
def base_url():
    """基础 URL"""
    return BASE_URL
