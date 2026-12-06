# Football Team Manager (Sân 7)

Website quản lý đội bóng đá phong trào sân 7 với giao diện **Modern Football Dashboard (Dark Theme)**, sử dụng kiến trúc gọn nhẹ **HTML5 / CSS3 / Vanilla JS + Google Apps Script + Google Sheets**.

## Tính năng chính
- **Authentication & RBAC**: Đăng nhập/đăng xuất bảo mật (mật khẩu băm `HMAC-SHA256 + random salt + 1000 rounds`, token ký `HMAC-SHA256`), phân quyền `Admin` / `Member` kiểm tra ở cả backend và frontend, khởi tạo Admin đầu tiên an toàn không hardcode mật khẩu.
- **Dashboard**: Tên & logo đội bóng, thống kê cầu thủ theo 7 vị trí, số dư quỹ hiện tại, điểm đánh giá trung bình, Top 5 cầu thủ xếp hạng cao nhất, đội hình sân 7 gần nhất và giao dịch mới nhất.
- **Player Management**: CRUD cầu thủ, tìm kiếm, lọc theo vị trí & trạng thái, chuyển đổi dạng Card / Table, hồ sơ chi tiết cầu thủ.
- **Player Ranking**: Chấm điểm 7 tiêu chí (`Speed`, `Shooting`, `Passing`, `Dribbling`, `Defending`, `Physical`, `Teamwork`), tự động tính `Overall` (0–100), hỗ trợ trọng số theo từng vị trí, biểu đồ **SVG Radar Chart**.
- **Team Lineup**: Sân bóng 7 người nhìn từ trên xuống với 4 sơ đồ (`2-3-1`, `3-2-1`, `2-1-2-1`, `3-1-2`), kéo-thả hoặc bấm chọn cầu thủ đá chính & dự bị, chống trùng cầu thủ ở 2 vị trí, lưu và chọn đội hình sử dụng.
- **Team Finance**: Quản lý thu chi quỹ đội, tự động tính số dư (`Total Income - Total Expense`), lọc theo tháng/loại/trạng thái, chỉnh sửa & hủy giao dịch có lưu dấu vết thay đổi (`AuditLog`).
- **Settings**: Cài đặt thông tin đội bóng, quản lý tài khoản thành viên (tạo/khóa/kích hoạt/đổi mật khẩu), cấu hình trọng số đánh giá theo vị trí, kiểm tra kết nối Google Apps Script.

## Cấu trúc thư mục
```
soccer_Managerment/
├── index.html
├── css/style.css
├── js/
│   ├── api.js
│   ├── app.js
│   ├── auth.js
│   ├── players.js
│   ├── ranking.js
│   ├── lineup.js
│   ├── finance.js
│   └── settings.js
├── backend/
│   ├── appsscript.json
│   ├── Code.gs
│   ├── Utils.gs
│   ├── Database.gs
│   ├── Auth.gs
│   ├── Players.gs
│   ├── Ranking.gs
│   ├── Lineup.gs
│   └── Finance.gs
└── docs/
    ├── ARCHITECTURE.md
    └── DEPLOYMENT.md
```

## Tài liệu
- Kiến trúc & Database Schema: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- Hướng dẫn triển khai từ A–Z: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)

