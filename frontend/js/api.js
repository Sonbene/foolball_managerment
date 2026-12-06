/**
 * frontend/js/api.js
 * Module API tập trung giao tiếp với Google Apps Script Web App.
 * Mọi cấu hình Endpoint và HTTP request đều đi qua file này.
 */

window.FTM = window.FTM || {};

(function () {
  // Cấu hình URL Google Apps Script Web App tại một vị trí duy nhất.
  // Sau khi Deploy trên Google Apps Script, dán URL vào đây trước khi đưa lên hosting,
  // hoặc cấu hình trực tiếp trên giao diện Đăng nhập / Settings.
  const DEFAULT_API_URL = '';

  const STORAGE_KEY_URL = 'ftm_api_url';
  const STORAGE_KEY_TOKEN = 'ftm_auth_token';

  function isFileProtocol() {
    return typeof window !== 'undefined' && window.location && window.location.protocol === 'file:';
  }

  function isValidGasUrl(url) {
    if (!url || typeof url !== 'string') return false;
    try {
      const parsed = new URL(url.trim());
      return parsed.protocol === 'https:' && parsed.hostname.endsWith('google.com');
    } catch (e) {
      return false;
    }
  }

  function getApiUrl() {
    const saved = localStorage.getItem(STORAGE_KEY_URL);
    return (saved || DEFAULT_API_URL || '').trim();
  }

  function isConfigured() {
    return Boolean(getApiUrl());
  }

  function setApiUrl(url) {
    const clean = String(url || '').trim();
    if (!clean) {
      localStorage.removeItem(STORAGE_KEY_URL);
      return '';
    }
    if (!isValidGasUrl(clean)) {
      throw new Error('URL không hợp lệ. URL phải bắt đầu bằng https:// và thuộc Google Apps Script.');
    }
    localStorage.setItem(STORAGE_KEY_URL, clean);
    return clean;
  }

  function getToken() {
    return localStorage.getItem(STORAGE_KEY_TOKEN) || sessionStorage.getItem(STORAGE_KEY_TOKEN) || '';
  }

  function setToken(token, remember) {
    clearToken();
    if (!token) return;
    if (remember) {
      localStorage.setItem(STORAGE_KEY_TOKEN, token);
    } else {
      sessionStorage.setItem(STORAGE_KEY_TOKEN, token);
    }
  }

  function clearToken() {
    localStorage.removeItem(STORAGE_KEY_TOKEN);
    sessionStorage.removeItem(STORAGE_KEY_TOKEN);
  }

  /**
   * Gửi POST payload dạng text/plain (simple CORS request) để tránh OPTIONS preflight
   * và xử lý redirect 302 tự động của Google Apps Script Web App.
   * Token được đặt trong body JSON, tuyệt đối không đưa vào URL query string.
   */
  async function call(action, payload) {
    if (isFileProtocol()) {
      throw new Error('Không thể kết nối backend từ giao thức file://. Hãy chạy frontend qua HTTP server (Live Server, python -m http.server hoặc static hosting).');
    }

    const url = getApiUrl();
    if (!url) {
      throw new Error('Chưa cấu hình Google Apps Script Web App URL. Vui lòng thiết lập URL trong phần Cấu hình hoặc biến DEFAULT_API_URL.');
    }

    const body = JSON.stringify({
      action: action,
      token: getToken(),
      payload: payload || {},
    });

    let response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'text/plain;charset=utf-8',
        },
        body: body,
        redirect: 'follow',
        credentials: 'omit',
      });
    } catch (networkErr) {
      throw new Error('Không thể kết nối đến Google Apps Script. Kiểm tra lại URL, mạng hoặc quyền truy cập Web App ("Anyone").');
    }

    let json;
    try {
      json = await response.json();
    } catch (parseErr) {
      throw new Error('Phản hồi từ Google Apps Script không phải JSON hợp lệ. Hãy kiểm tra quyền truy cập Web App là "Anyone".');
    }

    if (!json || !json.success) {
      const code = json && json.code ? json.code : response.status;
      const errMsg = (json && json.error) || 'Yêu cầu thất bại.';
      if (code === 401 && action !== 'auth.login' && typeof window.FTM.onUnauthorized === 'function') {
        window.FTM.onUnauthorized(errMsg);
      }
      const err = new Error(errMsg);
      err.code = code;
      throw err;
    }

    return json.data;
  }

  /**
   * Kiểm tra kết nối tới Google Apps Script Web App qua endpoint GET healthcheck.
   */
  async function healthCheck(targetUrl) {
    if (isFileProtocol()) {
      throw new Error('Không hỗ trợ kết nối từ file://. Hãy mở frontend qua HTTP/HTTPS.');
    }
    const url = String(targetUrl || getApiUrl()).trim();
    if (!isValidGasUrl(url)) {
      throw new Error('URL Google Apps Script phải bắt đầu bằng https:// (ví dụ: https://script.google.com/macros/s/.../exec).');
    }

    let res;
    try {
      res = await fetch(url, {
        method: 'GET',
        redirect: 'follow',
        credentials: 'omit',
      });
    } catch (networkErr) {
      throw new Error('Không thể kết nối đến URL này. Kiểm tra lại trạng thái Deploy Web App ("Anyone").');
    }

    let json;
    try {
      json = await res.json();
    } catch (e) {
      throw new Error('Endpoint không trả về JSON. Hãy đảm bảo quyền truy cập Web App là "Anyone" (Bất kỳ ai).');
    }

    if (!json || !json.success) {
      throw new Error((json && json.error) || 'Endpoint không phản hồi đúng chuẩn API.');
    }
    return json.data;
  }

  window.FTM.api = {
    DEFAULT_API_URL: DEFAULT_API_URL,
    isFileProtocol: isFileProtocol,
    isConfigured: isConfigured,
    isValidGasUrl: isValidGasUrl,
    getApiUrl: getApiUrl,
    setApiUrl: setApiUrl,
    getToken: getToken,
    setToken: setToken,
    clearToken: clearToken,
    call: call,
    healthCheck: healthCheck,
  };
})();
