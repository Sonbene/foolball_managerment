# Hướng Dẫn Triển Khai — Football Team Manager (Sân 7)

Tài liệu này hướng dẫn từng bước triển khai hệ thống từ con số 0 lên **Google Sheets + Google Apps Script + Static Web Hosting**.

---

## Bước 1: Tạo Google Spreadsheet (Database)

1. Truy cập [Google Sheets](https://sheets.google.com) và tạo một bảng tính mới.
2. Đặt tên bảng tính, ví dụ: `Football Team Manager DB`.
3. Kiểm tra múi giờ bảng tính: **Tệp (File) → Cài đặt (Settings) → Múi giờ**: chọn `(GMT+07:00) Bangkok / Hanoi`.
4. (Tùy chọn) Lưu lại **Spreadsheet ID** từ URL:
   `https://docs.google.com/spreadsheets/d/<SPREADSHEET_ID>/edit`

---

## Bước 2: Tạo Google Apps Script Project

**Cách khuyến nghị (Gắn trực tiếp vào Google Sheets — Bound Script):**
1. Trong file Google Sheets vừa tạo, mở menu **Tiện ích mở rộng (Extensions) → Apps Script**.
2. Đổi tên project thành `Football Team Manager API`.
3. Vào **Cài đặt dự án (Project Settings)** (biểu tượng bánh răng bên trái):
   - Tích chọn **"Hiển thị tệp kê khai 'appsscript.json' trong trình chỉnh sửa"**.

*(Nếu dùng Standalone Script, vào **Project Settings → Script Properties** và thêm thuộc tính `SPREADSHEET_ID` với giá trị ID ở Bước 1).*

---

## Bước 3 & 4: Thiết lập Database & Backend API

1. Mở file `appsscript.json` trong trình soạn thảo Apps Script và thay thế bằng nội dung của `backend/appsscript.json`.
2. Tạo/cập nhật đúng 8 tệp mã nguồn `.gs` trong Apps Script từ thư mục `backend/`:
   - `Code.gs` (thay thế nội dung mặc định)
   - `Utils.gs`
   - `Database.gs`
   - `Auth.gs`
   - `Players.gs`
   - `Ranking.gs`
   - `Lineup.gs`
   - `Finance.gs`
3. Nhấn **Lưu (Ctrl + S)**.
4. Chạy thử hàm khởi tạo database:
   - Chọn tệp `Database.gs`, ở thanh công cụ phía trên chọn hàm `ensureDatabaseInitialized_` → nhấn **Chạy (Run)**.
   - Google sẽ hỏi cấp quyền truy cập Google Sheets → chọn **Review Permissions → Advanced → Go to Football Team Manager API (unsafe) → Allow**.
   - Quay lại Google Sheets kiểm tra: 7 sheet (`Users`, `Players`, `PlayerRatings`, `Lineups`, `LineupPlayers`, `Transactions`, `Settings`) cùng các cột header và cấu hình mặc định đã được tạo tự động, không ghi đè dữ liệu cũ.

---

## Bước 5: Deploy thành Google Apps Script Web App

1. Ở góc phải trên trình soạn thảo Apps Script, nhấn **Triển khai (Deploy) → Tùy chọn triển khai mới (New deployment)**.
2. Ở mục **Chọn loại (Select type)**, chọn **Ứng dụng web (Web app)**.
3. Cấu hình như sau:
   - **Mô tả (Description)**: `v1.0`
   - **Thực thi dưới tên (Execute as)**: `Tôi (Me)`
   - **Người có quyền truy cập (Who has access)**: `Bất kỳ ai (Anyone)`
4. Nhấn **Triển khai (Deploy)** và sao chép **URL ứng dụng web (Web app URL)** có dạng:
   `https://script.google.com/macros/s/AKfycb.../exec`

> **Lưu ý khi cập nhật code backend sau này:**
> Mỗi lần sửa `.gs`, hãy chọn **Triển khai → Quản lý các bản triển khai → Sửa (biểu tượng bút) → Phiên bản mới → Triển khai** để URL không đổi và code mới có hiệu lực.

---

## Bước 6: Chuẩn bị & Host Frontend

Frontend chỉ gồm HTML5/CSS3/Vanilla JS (`index.html`, `css/`, `js/`), không cần bước build:

1. **(Tùy chọn)** Nếu muốn gán cứng sẵn URL backend cho mọi thành viên trong đội không cần nhập tay:
   - Mở `js/api.js`, dán Web App URL vào biến `DEFAULT_API_URL`:
     ```js
     const DEFAULT_API_URL = 'https://script.google.com/macros/s/AKfycb.../exec';
     ```
2. Đưa toàn bộ thư mục frontend (`index.html`, `css/`, `js/`) lên một dịch vụ static hosting miễn phí:
   - **GitHub Pages** (push lên repo → Settings → Pages)
   - **Netlify** / **Vercel** / **Cloudflare Pages** (kéo thả thư mục)
   - Hoặc chạy thử local bằng Live Server / `python -m http.server 8080`.

*(Lưu ý: Không mở trực tiếp bằng `file://` nếu trình duyệt chặn `localStorage`/CORS; hãy chạy qua HTTP/HTTPS).*

---

## Bước 7: Kết nối Frontend với Backend

1. Mở trang web đã host.
2. Nếu chưa gán `DEFAULT_API_URL` ở Bước 6, nhấn nút **Cấu hình** ở hộp trạng thái kết nối trên màn hình đăng nhập, dán Web App URL ở Bước 5 và nhấn **Lưu & Kết nối**.
3. Đèn trạng thái chuyển xanh (`Đã kết nối Google Apps Script`).

---

## Bước 8: Tạo tài khoản Admin ban đầu (Quy trình khởi tạo an toàn)

Hệ thống không chứa mật khẩu mặc định trong mã nguồn. Khi sheet `Users` còn trống (`0` tài khoản), bạn có thể tạo Admin đầu tiên theo một trong 2 cách:

- **Cách 1 (Qua giao diện Setup Wizard trên Web):**
  Ngay khi kết nối thành công với database mới, màn hình đăng nhập tự động hiển thị biểu mẫu **"Khởi tạo lần đầu"**. Nhập Username Admin và mật khẩu mạnh (≥ 6 ký tự) → hệ thống băm mật khẩu bằng salt ngẫu nhiên + 1000 vòng SHA-256/HMAC và đăng nhập ngay. Ngay sau khi tài khoản đầu tiên được tạo, endpoint này tự động khóa vĩnh viễn.

- **Cách 2 (Trực tiếp trong Google Apps Script Editor):**
  Mở `Auth.gs`, chạy một lệnh tạm thời hoặc gọi `createInitialAdmin('admin', 'MatKhauManhCuaBan')` từ hàm test trong editor, sau đó xóa hàm test đi.

---

## Bước 9: Hướng dẫn sử dụng & Quản lý dữ liệu

1. **Thiết lập đội bóng (`Settings`)**: Admin cập nhật Tên đội, URL Logo, Sân nhà, Mô tả.
2. **Tạo tài khoản cho thành viên (`Settings → Quản lý tài khoản`)**: Admin tạo tài khoản `Member` cho anh em trong đội, liên kết với `PlayerID` (sau khi tạo cầu thủ), có thể Khóa/Kích hoạt hoặc Đặt lại mật khẩu bất cứ lúc nào.
3. **Quản lý cầu thủ (`Players`)**: Thêm đầy đủ danh sách cầu thủ sân 7, chọn vị trí chính (`GK`, `CB`, `LB/RB`, `CM`, `LM/RM`, `CAM`, `ST`), vị trí phụ, số áo, chân thuận.
4. **Chấm điểm & Xếp hạng (`Player Ranking`)**: Admin chấm 7 chỉ số (1–10); hệ thống tự tính Overall (0–100) và vẽ Radar Chart trực quan. Có thể tùy chỉnh trọng số theo vị trí trong `Settings → Trọng số xếp hạng`.
5. **Sắp xếp đội hình (`Team Lineup`)**: Chọn sơ đồ `2-3-1`, `3-2-1`, `2-1-2-1`, `3-1-2`; kéo-thả hoặc bấm chọn cầu thủ vào 7 vị trí đá chính và danh sách dự bị. Đặt một đội hình làm **Đội hình đang sử dụng** để hiển thị trên Dashboard.
6. **Quản lý quỹ (`Team Finance`)**: Ghi nhận các khoản thu (đóng quỹ, tiền sân, tài trợ) và chi (thuê sân, nước, đồng phục, giải đấu). Mọi chỉnh sửa hoặc hủy giao dịch đều lưu dấu vết chi tiết trong `AuditLog` và không bao giờ cho sửa trực tiếp số dư.

