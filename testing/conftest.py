"""
AI News 测试套件 - 根级配置

pytest-base-url 插件提供的同名 base_url fixture 是 session 级实例方法，
会触发 PytestRemovedIn10Warning；在此以模块级函数覆盖它。
"""
import pytest

BASE_URL = "http://localhost:3456"


@pytest.fixture(scope="session")
def base_url():
    """本地开发服务器地址（供 api / ui / performance 各子套件共用）"""
    return BASE_URL
