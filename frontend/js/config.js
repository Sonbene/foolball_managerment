/**
 * frontend/js/config.js
 * File cấu hình tập trung cho Frontend.
 *
 * Sau khi Deploy Google Apps Script thành Web App, dán URL vào API_URL bên dưới.
 * Ví dụ: 'https://script.google.com/macros/s/<DEPLOYMENT_ID>/exec'
 *
 * Lưu ý:
 * - Đây là URL endpoint công khai của Web App (giống địa chỉ backend server),
 *   mọi thao tác dữ liệu vẫn bắt buộc đăng nhập và kiểm tra quyền ở Google Apps Script.
 * - Tuyệt đối KHÔNG lưu mật khẩu, AUTH_SECRET hay Spreadsheet ID bí mật vào file này.
 */

window.FTM_CONFIG = {
  API_URL: 'https://script.google.com/macros/s/AKfycbxTJa8MyRzDfUBVnbZlyQ7yzMNFJjXOvBfPUU61VKHegFOLHoef-l-2Gh9fb3srm4dK/exec',
};
