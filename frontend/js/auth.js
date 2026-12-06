/**
 * js/auth.js
 * Authentication, initial Admin setup wizard, session persistence, and RBAC helpers.
 */

window.FTM = window.FTM || {};

(function () {
  function isAdmin() {
    const user = window.FTM.state && window.FTM.state.user;
    return Boolean(user && user.Role === 'Admin');
  }

  function updateApiStatusUI(status, message) {
    const dot = document.getElementById('api-status-dot');
    const text = document.getElementById('api-status-text');
    if (!dot || !text) return;
    dot.classList.remove('connected', 'error');
    if (status === 'connected') dot.classList.add('connected');
    if (status === 'error') dot.classList.add('error');
    text.textContent = message;
  }

  /**
   * Checks backend connection and determines whether initial Admin setup is required.
   */
  async function checkBackendAndSetup() {
    const url = window.FTM.api.getApiUrl();
    const urlInput = document.getElementById('api-url-input');
    const configForm = document.getElementById('api-config-form');
    const setupForm = document.getElementById('setup-form');
    const loginForm = document.getElementById('login-form');
    const fileAlert = document.getElementById('file-protocol-alert');
    const unconfiguredAlert = document.getElementById('backend-unconfigured-alert');

    if (urlInput) urlInput.value = url;

    if (window.FTM.api.isFileProtocol()) {
      if (fileAlert) fileAlert.classList.remove('hidden');
      if (unconfiguredAlert) unconfiguredAlert.classList.add('hidden');
      updateApiStatusUI('error', 'Không hỗ trợ chạy trực tiếp từ file://');
      setupForm.classList.add('hidden');
      loginForm.classList.add('hidden');
      return false;
    }
    if (fileAlert) fileAlert.classList.add('hidden');

    if (!url) {
      updateApiStatusUI('error', 'Chưa cấu hình Google Apps Script URL');
      configForm.classList.remove('hidden');
      if (unconfiguredAlert) unconfiguredAlert.classList.remove('hidden');
      setupForm.classList.add('hidden');
      loginForm.classList.add('hidden');
      return false;
    }

    if (unconfiguredAlert) unconfiguredAlert.classList.add('hidden');

    try {
      updateApiStatusUI('', 'Đang kiểm tra kết nối backend...');
      const setupInfo = await window.FTM.api.call('auth.setupStatus', {});
      updateApiStatusUI('connected', 'Đã kết nối Google Apps Script');
      configForm.classList.add('hidden');

      if (setupInfo && setupInfo.needsSetup) {
        setupForm.classList.remove('hidden');
        loginForm.classList.add('hidden');
      } else {
        setupForm.classList.add('hidden');
        loginForm.classList.remove('hidden');
      }
      return true;
    } catch (err) {
      updateApiStatusUI('error', err.message || 'Lỗi kết nối backend');
      configForm.classList.remove('hidden');
      loginForm.classList.remove('hidden');
      return false;
    }
  }

  /**
   * Initializes auth forms and tries restoring an existing session token.
   */
  async function initAuth() {
    const toggleBtn = document.getElementById('toggle-api-config-btn');
    const configForm = document.getElementById('api-config-form');
    const setupForm = document.getElementById('setup-form');
    const loginForm = document.getElementById('login-form');
    const logoutBtn = document.getElementById('logout-btn');

    toggleBtn.addEventListener('click', function () {
      configForm.classList.toggle('hidden');
    });

    configForm.addEventListener('submit', async function (e) {
      e.preventDefault();
      const inputVal = document.getElementById('api-url-input').value.trim();
      if (!inputVal) return;
      try {
        await window.FTM.api.healthCheck(inputVal);
        window.FTM.api.setApiUrl(inputVal);
        window.FTM.toast('Kết nối Google Apps Script thành công!', 'success');
        await checkBackendAndSetup();
      } catch (err) {
        updateApiStatusUI('error', err.message);
        window.FTM.toast(err.message, 'error');
      }
    });

    setupForm.addEventListener('submit', async function (e) {
      e.preventDefault();
      const username = document.getElementById('setup-username').value.trim();
      const password = document.getElementById('setup-password').value;
      const confirm = document.getElementById('setup-password-confirm').value;

      if (password !== confirm) {
        window.FTM.toast('Mật khẩu xác nhận không khớp.', 'error');
        return;
      }

      const btn = document.getElementById('setup-submit-btn');
      btn.disabled = true;
      try {
        const res = await window.FTM.api.call('auth.setupInitialAdmin', {
          username: username,
          password: password,
        });
        window.FTM.api.setToken(res.token, true);
        window.FTM.toast('Khởi tạo tài khoản Admin thành công!', 'success');
        await window.FTM.enterApp(res.user);
      } catch (err) {
        window.FTM.toast(err.message, 'error');
      } finally {
        btn.disabled = false;
      }
    });

    loginForm.addEventListener('submit', async function (e) {
      e.preventDefault();
      const username = document.getElementById('login-username').value.trim();
      const password = document.getElementById('login-password').value;
      const remember = document.getElementById('login-remember').checked;

      const btn = document.getElementById('login-submit-btn');
      btn.disabled = true;
      try {
        const res = await window.FTM.api.call('auth.login', {
          username: username,
          password: password,
        });
        window.FTM.api.setToken(res.token, remember);
        document.getElementById('login-password').value = '';
        window.FTM.toast(`Xin chào, ${res.user.Username}!`, 'success');
        await window.FTM.enterApp(res.user);
      } catch (err) {
        window.FTM.toast(err.message, 'error');
      } finally {
        btn.disabled = false;
      }
    });

    logoutBtn.addEventListener('click', async function () {
      try {
        if (window.FTM.api.getToken()) {
          await window.FTM.api.call('auth.logout', {});
        }
      } catch (e) {
        // Ignore network errors on logout and clear local session anyway
      }
      performLocalLogout('Đã đăng xuất.');
    });

    window.FTM.onUnauthorized = function (msg) {
      performLocalLogout(msg || 'Phiên đăng nhập đã hết hạn.', 'warning');
    };

    // Attempt auto-login if token exists and API URL is configured
    const existingToken = window.FTM.api.getToken();
    const url = window.FTM.api.getApiUrl();
    if (existingToken && url) {
      try {
        const me = await window.FTM.api.call('auth.me', {});
        window.FTM.state.settings = me.settings;
        await window.FTM.enterApp(me.user);
        return;
      } catch (err) {
        window.FTM.api.clearToken();
      }
    }

    window.FTM.showAuthScreen();
    await checkBackendAndSetup();
  }

  function performLocalLogout(message, toastType) {
    window.FTM.api.clearToken();
    window.FTM.state.user = null;
    window.FTM.showAuthScreen();
    checkBackendAndSetup();
    if (message) {
      window.FTM.toast(message, toastType || 'info');
    }
  }

  window.FTM.auth = {
    init: initAuth,
    isAdmin: isAdmin,
    checkBackendAndSetup: checkBackendAndSetup,
  };
})();

