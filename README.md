# Master Financial Plan (PWA)

Ứng dụng tổng quan tài chính cá nhân, dùng tốt nhất trên điện thoại. Dữ liệu được **đọc trực tiếp từ Google Sheet** "2026 - Financial Status" (tab **Master Sheet**) mỗi khi bạn mở app, khi quay lại app, và tự động mỗi 60 giây.

**Repo không chứa số liệu tài chính.** App chỉ đọc sheet sau khi bạn đăng nhập Google. Sheet phải được chia sẻ với tài khoản đó, nên người khác mở app cũng không thấy số của bạn. Link sheet, phiên đăng nhập và bản đệm dữ liệu chỉ lưu trên máy của bạn.

## Màn hình

- **Tổng quan**: Balance (tài sản ròng), Tổng tài sản / Tổng nợ, biểu đồ Tài sản và Nợ, tiến độ mục tiêu "End of 2026"
- **Tài sản**: phân bổ theo loại (tiền gửi, quỹ mở, chứng khoán, vàng, crypto) và từng tài khoản
- **Nợ**: nợ dài hạn, nợ thẻ, khoản "vay để gửi"
- **Dữ liệu**: toàn bộ số liệu của Master Sheet

App đọc theo bố cục của sheet: các nhóm ở dòng "Tài khoản đầu tư / Cho vay / Nợ dài hạn / Nợ thẻ TD", các khoản nằm bên dưới. Khi bạn thêm hoặc bớt dòng trong sheet, app tự nhận.

## Cài đặt lần đầu

### 1. Bật GitHub Pages (một lần)

Repo → **Settings → Pages → Build and deployment → Source: GitHub Actions**.
Sau đó mỗi lần đẩy code, workflow `.github/workflows/pages.yml` tự triển khai lên:

`https://dinhdoan169.github.io/DD-financialmanager/`

### 2. Tạo Google OAuth Client ID (một lần, khoảng 5 phút)

1. Vào <https://console.cloud.google.com/> và tạo một project mới (ví dụ "Financial Plan").
2. **APIs & Services → Library**: tìm **Google Sheets API** rồi bấm **Enable**.
3. **APIs & Services → OAuth consent screen**: chọn **External**, điền tên app và email. Ở mục **Test users**, thêm email Google của bạn. Để trạng thái **Testing** là đủ.
4. **APIs & Services → Credentials → Create credentials → OAuth client ID**:
   - Application type: **Web application**
   - Authorized JavaScript origins: `https://dinhdoan169.github.io`
   - Authorized redirect URIs: `https://dinhdoan169.github.io/DD-financialmanager/`
   - (Nếu muốn chạy thử trên máy: thêm `http://localhost:8000` và `http://localhost:8000/`)
5. Sao chép **Client ID** (dạng `xxxx.apps.googleusercontent.com`).

Client ID không phải bí mật. Bạn có thể dán vào phần Cài đặt của app, hoặc ghi vào `js/config.js` để khỏi nhập trên từng máy.

### 3. Trên điện thoại

1. Mở link GitHub Pages ở trên.
2. Bấm nút **Cài đặt** (góc phải): dán link Google Sheet và Client ID, rồi bấm **Lưu và kết nối**.
3. Đăng nhập Google và cho phép quyền **chỉ xem** Google Sheets.
4. Thêm app vào màn hình chính:
   - **iPhone (Safari)**: nút Chia sẻ → **Thêm vào MH chính**
   - **Android (Chrome)**: menu ⋮ → **Cài đặt ứng dụng** / **Thêm vào màn hình chính**

Phiên đăng nhập Google có hạn 1 giờ. App tự gia hạn ngầm khi bạn mở lại; nếu không được, app sẽ hiện nút **Đăng nhập**.

## Chạy trên máy

```bash
python3 -m http.server 8000   # mở http://localhost:8000
```

Khi chưa kết nối, app hiển thị **dữ liệu mẫu (số giả)** để xem thử giao diện.

## Cấu trúc

| File | Vai trò |
|---|---|
| `index.html` | Khung app: thanh trên, 4 tab dưới, bảng Cài đặt |
| `js/sheet.js` | Đăng nhập Google (OAuth), đọc Sheets API, chuyển bố cục Master Sheet thành dữ liệu |
| `js/app.js` | Giao diện, biểu đồ, tự làm mới |
| `js/config.js` | Cấu hình mặc định (Client ID, tên tab, chu kỳ làm mới) |
| `js/demo.js` | Dữ liệu mẫu (số giả) |
| `manifest.webmanifest`, `sw.js`, `icons/` | PWA: cài lên màn hình chính, mở được khi offline với số liệu lần cuối |
| `.github/workflows/pages.yml` | Tự triển khai lên GitHub Pages |
