# Football Team Manager — Hệ Thống Quản Lý Đội Bóng Đá Phong Trào (Sân 7)

## 1. Giới thiệu dự án

**Football Team Manager** là website quản lý đội bóng đá phong trào sân 7 gọn nhẹ, hiện đại (Dark Theme) và dễ triển khai thực tế miễn phí.

Các chức năng chính:
- **Đăng nhập & Phân quyền**: Tài khoản riêng cho từng thành viên (`Admin` / `Member`). Mật khẩu được băm an toàn ở backend, kiểm tra quyền trên mọi API.
- **Dashboard tổng quan**: Tên và logo đội bóng, thống kê quân số theo 7 vị trí, số dư quỹ hiện tại, Top 5 cầu thủ xếp hạng cao nhất, đội hình ra sân gần nhất và lịch sử thu chi mới nhất.
- **Quản lý cầu thủ (`Players`)**: Thêm, sửa, xóa cầu thủ; tìm kiếm, lọc theo vị trí/trạng thái; xem dạng thẻ hoặc dạng bảng và hồ sơ chi tiết.
- **Xếp hạng cầu thủ (`Player Ranking`)**: Chấm điểm 7 tiêu chí (`Speed`, `Shooting`, `Passing`, `Dribbling`, `Defending`, `Physical`, `Teamwork`), tự tính điểm tổng thể `Overall` (0–100), hỗ trợ trọng số theo từng vị trí, biểu đồ **SVG Radar Chart**.
- **Sắp xếp đội hình sân 7 (`Team Lineup`)**: Sơ đồ `2-3-1`, `3-2-1`, `2-1-2-1`, `3-1-2`; kéo-thả hoặc bấm chọn cầu thủ đá chính & dự bị; tự động chặn trùng cầu thủ ở 2 vị trí.
- **Quản lý quỹ đội (`Team Finance`)**: Ghi nhận thu/chi, tự động tính số dư (`Tổng thu - Tổng chi`), lọc theo tháng/loại/trạng thái, sửa và hủy giao dịch có lưu dấu vết thay đổi (`AuditLog`).
- **Cài đặt (`Settings`)**: Cập nhật thông tin đội bóng, quản lý tài khoản thành viên (tạo, khóa/mở khóa, đổi mật khẩu), cấu hình trọng số đánh giá theo vị trí.

---

## 2. Kiến trúc hệ thống

Hệ thống tách biệt hoàn toàn **Frontend** và **Backend** để dễ quản lý phiên bản trên GitHub và triển khai độc lập:

- **GitHub**: Lưu trữ toàn bộ mã nguồn (`frontend/` và `backend/`).
- **Frontend (`frontend/`)**: HTML5, CSS3, Vanilla JavaScript + Lucide Icons (CDN). Có thể chạy trên máy cục bộ qua HTTP server hoặc đưa lên static hosting (như **Cloudflare Pages** ở giai đoạn sau) mà không cần thay đổi cấu trúc.
- **Backend (`backend/`)**: **Google Apps Script Web App** xử lý toàn bộ nghiệp vụ, xác thực, phân quyền và validate dữ liệu.
- **Database**: **Google Sheets** gồm 7 sheet (`Users`, `Players`, `PlayerRatings`, `Lineups`, `LineupPlayers`, `Transactions`, `Settings`).

**Cơ chế giao tiếp & Tương thích CORS với Google Apps Script:**
- Google Apps Script Web App không hỗ trợ `OPTIONS` preflight cho `Content-Type: application/json` và phản hồi bằng HTTP `302` redirect sang `script.googleusercontent.com`.
- Vì vậy, module tập trung [`frontend/js/api.js`](frontend/js/api.js) gửi toàn bộ request `POST` với `Content-Type: text/plain;charset=utf-8` (simple CORS request, không kích hoạt preflight), `redirect: 'follow'` và `credentials: 'omit'`.
- Token xác thực và mật khẩu luôn nằm trong phần thân (`body`) của `POST`, không bao giờ đưa lên URL hay query string.

---

## 3. Cấu trúc thư mục

```text
football-team-manager/
├── frontend/                  # Mã nguồn giao diện web (deploy lên static hosting)
│   ├── index.html             # Trang chính ứng dụng
│   ├── css/
│   │   └── style.css          # Giao diện Dark Theme & Responsive
│   ├── js/
│   │   ├── config.js          # File cấu hình tập trung URL Backend (API_URL)
│   │   ├── api.js             # Module API tập trung gọi Google Apps Script
│   │   ├── app.js             # Router, Dashboard và tiện ích giao diện
│   │   ├── auth.js            # Đăng nhập, đăng xuất, khởi tạo Admin đầu tiên
│   │   ├── players.js         # Quản lý cầu thủ
│   │   ├── ranking.js         # Xếp hạng & Radar Chart
│   │   ├── lineup.js          # Sơ đồ đội hình sân 7
│   │   ├── finance.js         # Quản lý thu chi & Audit Log
│   │   └── settings.js        # Cài đặt đội, tài khoản & trọng số
│   └── assets/
│       └── crest.svg          # Biểu trưng & favicon mặc định
├── backend/                   # Mã nguồn Google Apps Script (copy lên Apps Script Editor)
│   ├── Code.gs                # Entry point (doGet/doPost), Router, Dashboard, Settings
│   ├── Utils.gs               # Băm mật khẩu, ký HMAC token, kiểm tra dữ liệu
│   ├── Database.gs            # Đọc/ghi batch Google Sheets, khóa đồng thời, tự tạo bảng
│   ├── Auth.gs                # Xác thực, khởi tạo Admin, quản lý tài khoản
│   ├── Players.gs             # Nghiệp vụ cầu thủ
│   ├── Ranking.gs             # Tính điểm Overall & bảng xếp hạng
│   ├── Lineup.gs              # Lưu và kích hoạt đội hình sân 7
│   ├── Finance.gs             # Thu/chi, tính số dư và lưu AuditLog
│   └── appsscript.json        # Tệp cấu hình dự án Google Apps Script
├── docs/
│   └── ARCHITECTURE.md        # Tài liệu chi tiết kiến trúc & Database Schema
├── .gitignore                 # Chặn đẩy file nhạy cảm, dữ liệu cá nhân lên GitHub
└── README.md                  # Tài liệu hướng dẫn sử dụng & triển khai
```

---

## 4. Cài đặt và chạy frontend local

> **Quan trọng:** Không mở trực tiếp file `frontend/index.html` bằng đường dẫn `file://` (nhấp đúp file trong Windows Explorer), vì trình duyệt chặn gọi API cross-origin và chia sẻ bộ nhớ lưu trữ từ `file://`.

Hãy chạy thư mục `frontend/` qua một HTTP server cục bộ bằng một trong các cách sau:

- **Cách 1 — Dùng VS Code Live Server (khuyên dùng):**
  1. Cài extension **Live Server** trong VS Code.
  2. Mở thư mục `frontend/index.html`, nhấn **Go Live** ở góc phải dưới (hoặc chuột phải chọn **Open with Live Server**).

- **Cách 2 — Dùng Python (có sẵn trên nhiều máy):**
  ```bash
  cd frontend
  python -m http.server 8080
  ```
  Sau đó mở trình duyệt tại địa chỉ hiển thị trên terminal (thường là cổng `8080`).

---

## 5. Cách tạo Google Spreadsheet (Database)

1. Đăng nhập tài khoản Google của bạn và truy cập [Google Sheets](https://sheets.google.com).
2. Nhấn **Trống (Blank)** để tạo một bảng tính mới.
3. Đặt tên bảng tính (ví dụ: `Football Team Manager DB`).
4. Thiết lập múi giờ đúng để lưu ngày tháng chính xác:
   - Vào **Tệp (File) → Cài đặt (Settings)**.
   - Tại **Múi giờ (Time zone)**, chọn `(GMT+07:00) Bangkok / Hanoi`.
   - Nhấn **Lưu cài đặt**.

---

## 6. Cách tạo Google Apps Script

Trong cửa sổ Google Sheets vừa tạo ở Bước 5:

1. Trên thanh menu, chọn **Tiện ích mở rộng (Extensions) → Apps Script**.
2. Một tab trình soạn thảo **Apps Script** mới sẽ mở ra và tự động gắn kết với file Google Sheets này.
3. Nhấn vào tiêu đề **Dự án không có tiêu đề (Untitled project)** ở góc trên bên trái, đổi tên thành `Football Team Manager API`.
4. Ở menu dọc bên trái, nhấn vào **Cài đặt dự án (Project Settings)** (biểu tượng bánh răng):
   - Tích chọn **"Hiển thị tệp kê khai 'appsscript.json' trong trình chỉnh sửa"** (*Show "appsscript.json" manifest file in editor*).
5. *(Tùy chọn nâng cao)* Nếu bạn tạo Apps Script độc lập không đi từ Google Sheets, hãy vào **Project Settings → Thuộc tính tập lệnh (Script Properties) → Thêm thuộc tính tập lệnh**, đặt tên thuộc tính là `SPREADSHEET_ID` và dán ID của file Google Sheets (chuỗi ký tự nằm giữa `/d/` và `/edit` trên thanh địa chỉ). Nếu đã tạo từ menu **Extensions → Apps Script** của Sheets thì không cần bước này.

---

## 7. Cách đưa các file backend lên Apps Script

Quay lại tab **Trình chỉnh sửa (Editor)** (`</>`) trong Apps Script:

1. **Cập nhật `appsscript.json`:**
   - Nhấp vào file `appsscript.json` ở danh sách bên trái.
   - Xóa toàn bộ nội dung cũ, dán toàn bộ nội dung từ file `backend/appsscript.json` trong project này.
2. **Cập nhật `Code.gs`:**
   - Nhấp vào file `Code.gs` mặc định, xóa nội dung cũ (`myFunction`), dán nội dung từ `backend/Code.gs`.
3. **Tạo các file `.gs` còn lại:**
   - Nhấn dấu **`+` (Thêm tệp) → Tập lệnh (Script)** lần lượt tạo **7 tệp** với **đúng tên sau** (không gõ đuôi `.gs`, Apps Script tự thêm):
     1. `Utils`
     2. `Database`
     3. `Auth`
     4. `Players`
     5. `Ranking`
     6. `Lineup`
     7. `Finance`
   - Dán nội dung tương ứng từ thư mục `backend/` vào từng tệp.
4. Nhấn **Ctrl + S** (hoặc biểu tượng đĩa mềm) để lưu toàn bộ.

---

## 8. Cách khởi tạo database

Bạn có thể khởi tạo 7 sheet và dòng tiêu đề tự động theo cách sau (an toàn, không ghi đè dữ liệu cũ nếu đã có):

1. Trong Apps Script Editor, nhấp chọn tệp `Database.gs`.
2. Trên thanh công cụ phía trên vùng code, ở ô chọn hàm (bên cạnh nút Chạy/Run), chọn **`initializeDatabase`**.
3. Nhấn **Chạy (Run)**.
4. Ở lần chạy đầu tiên, Google sẽ hiện hộp thoại **Cấp quyền (Authorization required)**:
   - Nhấn **Xem lại quyền (Review Permissions)** → chọn tài khoản Google của bạn.
   - Nếu hiện cảnh báo *"Google hasn't verified this app"*, nhấn **Nâng cao (Advanced)** → nhấn **Go to Football Team Manager API (unsafe)** → nhấn **Cho phép (Allow)**.
5. Quay lại tab Google Sheets của bạn: bạn sẽ thấy 7 sheet (`Users`, `Players`, `PlayerRatings`, `Lineups`, `LineupPlayers`, `Transactions`, `Settings`) cùng đầy đủ cột tiêu đề và cấu hình mặc định đã được tạo sẵn.

**Deploy Backend thành Web App để lấy API URL:**
1. Ở góc phải trên cùng của Apps Script Editor, nhấn **Triển khai (Deploy) → Tùy chọn triển khai mới (New deployment)**.
2. Nhấn biểu tượng bánh răng bên cạnh *Chọn loại (Select type)* → chọn **Ứng dụng web (Web app)**.
3. Điền cấu hình bắt buộc:
   - **Mô tả (Description)**: `v1.0`
   - **Thực thi dưới dạng (Execute as)**: `Tôi (Me)`
   - **Người có quyền truy cập (Who has access)**: `Bất kỳ ai (Anyone)` *(Bắt buộc để frontend từ tên miền khác gọi được API mà không bị lỗi đăng nhập Google)*.
4. Nhấn **Triển khai (Deploy)** và sao chép **URL ứng dụng web (Web app URL)** (có dạng `https://script.google.com/macros/s/.../exec`).

---

## 9. Cách cấu hình API URL

Bạn có **2 cách** cấu hình (khuyên dùng Cách 1 trước khi đưa lên hosting cho cả đội dùng chung):

- **Cách 1 — Cấu hình tập trung trong file `frontend/js/config.js`:**
  1. Mở file `frontend/js/config.js`.
  2. Dán Web App URL bạn vừa sao chép ở Bước 8 vào `API_URL`:
     ```js
     window.FTM_CONFIG = {
       API_URL: 'https://script.google.com/macros/s/AKfycb.../exec',
     };
     ```
  3. Lưu file lại. Mọi thành viên truy cập website sẽ tự động kết nối tới backend này. (`frontend/js/api.js` tự động đọc `DEFAULT_API_URL` từ đây).

- **Cách 2 — Cấu hình trực tiếp trên giao diện trình duyệt:**
  - Nếu `DEFAULT_API_URL` đang để trống, màn hình đăng nhập sẽ hiển thị thông báo yêu cầu cấu hình Backend cùng ô nhập URL. Dán Web App URL và nhấn **Lưu & Kết nối**. (URL được lưu trong `localStorage` của trình duyệt hiện tại).

---

## 10. Cách tạo tài khoản Admin đầu tiên

Hệ thống không chứa tài khoản/mật khẩu mặc định trong mã nguồn để đảm bảo an toàn:

- **Cách 1 — Trực tiếp trên giao diện Web (nhanh nhất):**
  1. Mở trang web frontend sau khi đã cấu hình API URL ở Bước 9.
  2. Vì sheet `Users` đang trống (`0` tài khoản), hệ thống tự động hiển thị biểu mẫu **"Khởi tạo lần đầu"**.
  3. Nhập tên đăng nhập Admin (3–30 ký tự, chữ thường/số/`.`/`_`/`-`) và mật khẩu (tối thiểu 6 ký tự) → nhấn **Tạo tài khoản Admin & Đăng nhập**.
  4. Ngay sau khi tài khoản đầu tiên được tạo, chức năng khởi tạo công khai này sẽ **tự động khóa vĩnh viễn**.

- **Cách 2 — Tạo qua Script Properties trong Apps Script:**
  1. Trong Apps Script → **Project Settings → Script Properties**, thêm tạm 2 thuộc tính: `INIT_ADMIN_USERNAME` và `INIT_ADMIN_PASSWORD`.
  2. Quay lại Editor, mở `Auth.gs`, chọn hàm `createInitialAdminFromProperties` và nhấn **Chạy (Run)**.
  3. Hàm sẽ tạo tài khoản Admin đầu tiên và tự động xóa 2 thuộc tính tạm vừa thêm.

Sau khi đăng nhập bằng tài khoản Admin, vào mục **Settings → Quản lý tài khoản** để tạo tài khoản `Member` cho các thành viên khác trong đội.

---

## 11. Cách cập nhật backend

Mỗi khi bạn chỉnh sửa code trong các file `.gs` trên Google Apps Script:

1. Dán code mới vào các file tương ứng trên Apps Script Editor và nhấn **Lưu (Ctrl + S)**.
2. **Quan trọng:** Không tạo "New deployment" (vì sẽ đổi URL mới). Thay vào đó hãy vào **Triển khai (Deploy) → Quản lý các bản triển khai (Manage deployments)**.
3. Nhấn biểu tượng **Chỉnh sửa (hình cây bút)** ở bản triển khai đang dùng.
4. Tại mục **Phiên bản (Version)**, chọn **Phiên bản mới (New version)** → nhấn **Triển khai (Deploy)**.
5. Giữ nguyên URL cũ, frontend không cần sửa URL và **dữ liệu trong Google Sheets hoàn toàn không bị mất hay ghi đè**.

---

## 12. Cách quản lý source code bằng Git

1. Khởi tạo Git tại thư mục gốc của project (nếu chưa có):
   ```bash
   git init
   ```
2. Kiểm tra trạng thái để chắc chắn `.gitignore` đang chặn các file nhạy cảm/tạm:
   ```bash
   git status
   ```
3. Thêm và commit toàn bộ source code:
   ```bash
   git add .
   git commit -m "Initial commit: Football Team Manager (frontend + GAS backend)"
   ```
4. Tạo một repository mới trên GitHub (không tích *Add a README* để tránh xung đột), sau đó kết nối và đẩy code lên:
   ```bash
   git branch -M main
   git remote add origin https://github.com/<ten-tai-khoan>/<ten-repo>.git
   git push -u origin main
   ```
5. **Quy tắc an toàn khi dùng Git:**
   - Tuyệt đối không commit mật khẩu, `AUTH_SECRET`, `SPREADSHEET_ID` bí mật hay file xuất dữ liệu thành viên (`.csv`, `.xlsx`) lên GitHub.
   - Sau này khi triển khai **Cloudflare Pages**, chỉ cần trỏ **Build output directory** (Root directory) về thư mục `frontend` (không cần build command).
