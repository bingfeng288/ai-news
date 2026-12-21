"""
用户认证 UI 测试
"""
import pytest
from playwright.sync_api import Page, expect


class TestAuthUI:
    """认证弹窗交互测试（不涉及真实 Supabase 调用）"""

    def test_login_button_visible_when_not_logged_in(self, page: Page):
        """未登录时显示 Login 按钮"""
        auth_btn = page.locator("#auth-btn")
        expect(auth_btn).to_be_visible()
        expect(auth_btn).to_have_text("Login")

    def test_open_login_modal(self, page: Page):
        """TC-FUNC-014: 打开登录弹窗"""
        page.click("#auth-btn")

        modal = page.locator("#auth-modal")
        expect(modal).to_be_visible()

        # 标题
        expect(page.locator("#auth-modal-title")).to_have_text("Sign In")

        # 表单元素
        expect(page.locator("#auth-email")).to_be_visible()
        expect(page.locator("#auth-password")).to_be_visible()
        expect(page.locator("#auth-submit-btn")).to_have_text("Sign In")

        # 切换链接
        expect(page.locator("#auth-switch-text")).to_contain_text("Don't have an account?")
        expect(page.locator("#auth-switch-link")).to_have_text("Register")

    def test_switch_to_register_mode(self, page: Page):
        """切换到注册模式"""
        page.click("#auth-btn")
        page.click("#auth-switch-link")

        expect(page.locator("#auth-modal-title")).to_have_text("Create Account")
        expect(page.locator("#auth-submit-btn")).to_have_text("Create Account")
        expect(page.locator("#auth-switch-text")).to_contain_text("Already have an account?")
        expect(page.locator("#auth-switch-link")).to_have_text("Login")

    def test_switch_back_to_login_mode(self, page: Page):
        """从注册切回登录"""
        page.click("#auth-btn")
        page.click("#auth-switch-link")  # -> register
        page.click("#auth-switch-link")  # -> login

        expect(page.locator("#auth-modal-title")).to_have_text("Sign In")

    def test_close_modal_with_x_button(self, page: Page):
        """TC-FUNC-020: 点击关闭按钮"""
        page.click("#auth-btn")
        expect(page.locator("#auth-modal")).to_be_visible()

        page.click("#auth-modal-close")
        expect(page.locator("#auth-modal")).to_be_hidden()

    def test_close_modal_with_overlay_click(self, page: Page):
        """TC-FUNC-020: 点击弹窗外部关闭"""
        page.click("#auth-btn")
        expect(page.locator("#auth-modal")).to_be_visible()

        # 点击 overlay（模态框外部）
        page.locator("#auth-modal").click(position={"x": 10, "y": 10})
        page.wait_for_timeout(300)
        expect(page.locator("#auth-modal")).to_be_hidden()

    def test_login_form_validation_empty_fields(self, page: Page):
        """空字段提交被阻止（HTML5 required）"""
        page.click("#auth-btn")

        # 不填写任何内容直接提交
        page.click("#auth-submit-btn")

        # 表单不应提交（弹窗仍然打开）
        expect(page.locator("#auth-modal")).to_be_visible()

    def test_login_form_password_minlength(self, page: Page):
        """密码最小长度验证"""
        page.click("#auth-btn")

        password_input = page.locator("#auth-password")
        minlength = password_input.get_attribute("minlength")
        assert minlength == "6"

    def test_email_input_type(self, page: Page):
        """邮箱输入框类型验证"""
        page.click("#auth-btn")

        email_input = page.locator("#auth-email")
        input_type = email_input.get_attribute("type")
        assert input_type == "email"

    def test_user_menu_hidden_when_not_logged_in(self, page: Page):
        """未登录时用户菜单隐藏"""
        user_menu = page.locator("#user-menu")
        expect(user_menu).to_be_hidden()

    def test_newsletter_subscribe_opens_register(self, page: Page):
        """TC-FUNC-029: 未登录点击订阅弹出注册"""
        # 填写邮箱并提交 newsletter 表单
        page.fill(".newsletter-input", "test@example.com")
        page.click(".newsletter-btn")

        # 应弹出认证弹窗（注册模式）
        expect(page.locator("#auth-modal")).to_be_visible()
