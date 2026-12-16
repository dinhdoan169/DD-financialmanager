/**
 * Cấu hình mặc định. Không đặt số liệu tài chính ở đây — repo là công khai.
 *
 * GOOGLE_CLIENT_ID: OAuth Client ID (loại "Web application") tạo trong Google Cloud Console.
 *   Client ID không phải bí mật, có thể commit. Nếu để trống, nhập trong phần Cài đặt của app.
 * SHEET_ID: để trống để không lộ ID sheet; nhập link sheet trong Cài đặt (lưu trên máy).
 */
window.APP_CONFIG = {
  GOOGLE_CLIENT_ID: "",
  SHEET_ID: "",
  SHEET_TAB: "Master Sheet",
  SCOPE: "https://www.googleapis.com/auth/spreadsheets.readonly",
  REFRESH_SECONDS: 60
};
