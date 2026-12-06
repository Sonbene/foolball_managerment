# Kiến trúc hệ thống & Thiết kế Database — Football Team Manager (Sân 7)

## 1. Kiến trúc tổng thể (System Architecture)

Hệ thống được thiết kế theo mô hình **3-tier serverless nhẹ** (Static Frontend + Google Apps Script API + Google Sheets Database), tối ưu cho đội bóng đá phong trào sân 7: miễn phí vận hành, dữ liệu tập trung, dễ triển khai và bảo trì.

```
┌───────────────────────────────────────────────────────────────────┐
│                   FRONTEND (HTML5 / CSS3 / Vanilla JS)            │
│  index.html + css/style.css + js/{api,app,auth,players,...}.js    │
│  - Hosted: GitHub Pages / Netlify / Vercel / Local HTTP Server    │
│  - Auth State: Signed Token in localStorage                       │
│  - Transport: fetch(GAS_URL, POST text/plain) -> tránh CORS       │
└───────────────────────────────┬───────────────────────────────────┘
                                │ HTTPS POST (JSON in text/plain)
                                ▼
┌───────────────────────────────────────────────────────────────────┐
│              BACKEND API (Google Apps Script Web App)             │
│  Code.gs (Router & Dashboard & Settings)                          │
│  ├── Auth.gs      (Login, Setup Admin, User CRUD, HMAC Token)     │
│  ├── Players.gs   (Player CRUD, Filter, Detail)                   │
│  ├── Ranking.gs   (7-Criteria Ratings, Overall Calc, Leaderboard) │
│  ├── Lineup.gs    (7v7 Formations, Drag-Drop Slots, Substitutes)  │
│  ├── Finance.gs   (Income/Expense, Auto Balance, Audit Trail)     │
│  ├── Database.gs  (Batch Read/Write, Auto-Init, LockService)      │
│  └── Utils.gs     (PBKDF2-like Hash, HMAC-SHA256, Validation)     │
└───────────────────────────────┬───────────────────────────────────┘
                                │ SpreadsheetApp (Batch API + Lock)
                                ▼
┌───────────────────────────────────────────────────────────────────┐
│                   DATABASE (Google Sheets)                        │
│  1. Users          4. Lineups         7. Settings                 │
│  2. Players        5. LineupPlayers                               │
│  3. PlayerRatings  6. Transactions                                │
└───────────────────────────────────────────────────────────────────┘
```

### Luồng hoạt động & Bảo mật cốt lõi
1. **Chống CORS Preflight**: Trình duyệt không gửi `OPTIONS` preflight với `Content-Type: text/plain;charset=utf-8`. Frontend gửi JSON string qua `POST text/plain`; GAS đọc từ `e.postData.contents` và trả về JSON (`ContentService.MimeType.JSON`).
2. **Xác thực & Phiên đăng nhập (HMAC-SHA256 Stateless Token + DB Check)**:
   - Mật khẩu được băm bằng thuật toán **iterated HMAC-SHA256 + random salt 16-byte** (`2000$saltHex$hashHex`), không bao giờ lưu plaintext.
   - Khi đăng nhập thành công, Backend tạo token ký bằng `AUTH_SECRET` (lưu trong `PropertiesService.getScriptProperties()`).
   - Mỗi request yêu cầu đăng nhập đều xác minh chữ ký token, kiểm tra hạn sử dụng, kiểm tra danh sách thu hồi (`CacheService` khi logout), và **đọc trạng thái `AccountStatus` + `Role` mới nhất từ sheet `Users`** để đảm bảo tài khoản bị khóa bị chặn ngay lập tức và quyền Admin/Member luôn kiểm tra ở Backend.
3. **Khởi tạo Admin an toàn**:
   - Không hardcode mật khẩu mặc định.
   - Chỉ khi sheet `Users` có `0` tài khoản, hệ thống mới mở endpoint `auth.setupInitialAdmin` (có `LockService` chống race condition) hoặc hàm `createInitialAdmin(username, password)` trong GAS Editor. Sau khi có tài khoản đầu tiên, endpoint khởi tạo tự động khóa vĩnh viễn.
4. **Hiệu năng & Đồng thời (Concurrency & Batch I/O)**:
   - Mọi thao tác ghi sử dụng `LockService.getScriptLock()` (`waitLock(15000)`).
   - Đọc/ghi theo batch (`getDataRange().getValues()`, `setValues()`), tuyệt đối không lặp `getRange().getValue()` theo từng ô.

---

## 2. Cấu trúc thư mục dự án

```
football-team-manager/
├── frontend/
│   ├── index.html              # Shell ứng dụng (Login, Setup, App Layout, Modals)
│   ├── css/
│   │   └── style.css           # Dark theme (#111318, #191D25, #202630, #32CD70) + Responsive
│   ├── js/
│   │   ├── api.js              # HTTP client tập trung giao tiếp Google Apps Script (DEFAULT_API_URL)
│   │   ├── app.js              # Router, State toàn cục, Dashboard, Toast, Modal, Sidebar
│   │   ├── auth.js             # Đăng nhập, Đăng xuất, Setup Admin ban đầu, Phân quyền UI
│   │   ├── players.js          # Quản lý cầu thủ (CRUD, tìm kiếm, lọc vị trí, hồ sơ chi tiết)
│   │   ├── ranking.js          # Bảng xếp hạng, chấm điểm 7 tiêu chí, SVG Radar Chart
│   │   ├── lineup.js           # Sân 7 người (2-3-1, 3-2-1, 2-1-2-1, 3-1-2), Kéo-thả & Chạm-chọn
│   │   ├── finance.js          # Thu chi quỹ đội, bộ lọc tháng/loại, nhật ký kiểm toán (Audit Log)
│   │   └── settings.js         # Cài đặt đội bóng, trọng số vị trí, quản lý tài khoản (Admin)
│   └── assets/
│       └── crest.svg           # Biểu trưng đội bóng & favicon
├── backend/
│   ├── appsscript.json         # Manifest Google Apps Script
│   ├── Code.gs                 # Entry point (doGet, doPost), API Router, Dashboard, Settings
│   ├── Utils.gs                # Password hashing, HMAC token, ID generator, Validators
│   ├── Database.gs             # Batch Sheet ORM, Auto-init 7 sheets & headers, LockService wrapper
│   ├── Auth.gs                 # Login, Logout, Initial Setup, User Account Management
│   ├── Players.gs              # Player CRUD & Validation
│   ├── Ranking.gs              # Ratings CRUD, Overall & Weighted Overall calculation
│   ├── Lineup.gs               # Lineups & LineupPlayers batch sync, Duplicate player guard
│   └── Finance.gs              # Transactions CRUD, Cancel with AuditLog, Balance computation
├── docs/
│   └── ARCHITECTURE.md         # Tài liệu kiến trúc & Database Schema
├── .gitignore                  # Loại trừ file nhạy cảm, dữ liệu cá nhân, file tạm
└── README.md                   # Hướng dẫn chi tiết triển khai & sử dụng
```

---

## 3. Chi tiết Google Sheets Database Schema

### Sheet 1: `Users`
| Cột | Kiểu | Mô tả |
|---|---|---|
| `UserID` | String (`USR-...`) | Khóa chính |
| `Username` | String | Tên đăng nhập duy nhất (lowercase) |
| `PasswordHash` | String | `2000$<saltHex>$<hashHex>` |
| `Role` | Enum | `Admin` \| `Member` |
| `PlayerID` | String | FK liên kết `Players.PlayerID` (có thể trống) |
| `AccountStatus` | Enum | `Active` \| `Inactive` |
| `CreatedAt` | ISO String | Thời gian tạo |
| `UpdatedAt` | ISO String | Thời gian cập nhật |

### Sheet 2: `Players`
| Cột | Kiểu | Mô tả |
|---|---|---|
| `PlayerID` | String (`PLY-...`) | Khóa chính |
| `FullName` | String | Họ và tên |
| `Nickname` | String | Biệt danh |
| `AvatarUrl` | String | URL ảnh đại diện |
| `JerseyNumber` | Number | Số áo (0–99) |
| `DateOfBirth` | String | `YYYY-MM-DD` (không bắt buộc) |
| `Phone` | String | Số điện thoại |
| `PrimaryPosition` | Enum | `GK`, `CB`, `LB/RB`, `CM`, `LM/RM`, `CAM`, `ST` |
| `SecondaryPositions` | String | Danh sách vị trí phụ, phân cách dấu phẩy |
| `PreferredFoot` | Enum | `Trái` \| `Phải` \| `Hai chân` |
| `HeightCm` | Number/Empty | Chiều cao cm (không bắt buộc) |
| `JoinedDate` | String | `YYYY-MM-DD` |
| `Status` | Enum | `Active` \| `Inactive` |
| `OverallRating` | Number | Điểm tổng thể (0–100) đồng bộ từ `PlayerRatings` |
| `CreatedAt` | ISO String | Thời gian tạo |
| `UpdatedAt` | ISO String | Thời gian cập nhật |

### Sheet 3: `PlayerRatings`
| Cột | Kiểu | Mô tả |
|---|---|---|
| `RatingID` | String (`RAT-...`) | Khóa chính |
| `PlayerID` | String | FK duy nhất tới `Players.PlayerID` |
| `Speed` | Number (1–10) | Tốc độ |
| `Shooting` | Number (1–10) | Dứt điểm |
| `Passing` | Number (1–10) | Chuyền bóng |
| `Dribbling` | Number (1–10) | Rê bóng |
| `Defending` | Number (1–10) | Phòng ngự |
| `Physical` | Number (1–10) | Thể lực |
| `Teamwork` | Number (1–10) | Phối hợp đồng đội |
| `Overall` | Number (0–100) | Tổng điểm (mặc định `(sum/7)*10`, hỗ trợ trọng số vị trí) |
| `UpdatedBy` | String | `Username` người cập nhật |
| `UpdatedAt` | ISO String | Thời gian cập nhật |

### Sheet 4: `Lineups`
| Cột | Kiểu | Mô tả |
|---|---|---|
| `LineupID` | String (`LNP-...`) | Khóa chính |
| `Name` | String | Tên đội hình (VD: `Đội hình đấu giải T12`) |
| `Formation` | Enum | `2-3-1` \| `3-2-1` \| `2-1-2-1` \| `3-1-2` |
| `IsActive` | Boolean | `true` nếu là đội hình đang chọn sử dụng |
| `Notes` | String | Ghi chú chiến thuật |
| `CreatedBy` | String | `Username` người tạo |
| `CreatedAt` | ISO String | Thời gian tạo |
| `UpdatedAt` | ISO String | Thời gian cập nhật |

### Sheet 5: `LineupPlayers`
| Cột | Kiểu | Mô tả |
|---|---|---|
| `LineupPlayerID` | String (`LP-...`) | Khóa chính |
| `LineupID` | String | FK tới `Lineups.LineupID` |
| `PlayerID` | String | FK tới `Players.PlayerID` (không trùng trong cùng `LineupID`) |
| `SlotKey` | String | Mã vị trí trên sân (`GK`, `S1`..`S6`) hoặc dự bị (`SUB1`..) |
| `RoleType` | Enum | `Starter` \| `Sub` |
| `PositionLabel` | String | Nhãn vị trí (`GK`, `CB`, `LB`, `RB`, `CM`, `LM`, `RM`, `CAM`, `ST`, `SUB`) |
| `PosX` | Number | Tọa độ ngang trên sân (%) |
| `PosY` | Number | Tọa độ dọc trên sân (%) |

### Sheet 6: `Transactions`
| Cột | Kiểu | Mô tả |
|---|---|---|
| `TransactionID` | String (`TRX-...`) | Khóa chính |
| `TransactionDate` | String | Ngày giao dịch (`YYYY-MM-DD`) |
| `Type` | Enum | `Income` \| `Expense` |
| `Amount` | Number | Số tiền (> 0) |
| `Actor` | String | Người thực hiện / nộp / chi |
| `Category` | String | Danh mục thu / chi |
| `Description` | String | Nội dung giao dịch |
| `Notes` | String | Ghi chú thêm |
| `Status` | Enum | `Active` \| `Cancelled` |
| `AuditLog` | JSON String | Mảng lịch sử thay đổi `[{at, by, action, changes}]` |
| `CreatedBy` | String | `Username` người tạo |
| `CreatedAt` | ISO String | Thời gian tạo |
| `UpdatedBy` | String | `Username` người sửa/hủy cuối |
| `UpdatedAt` | ISO String | Thời gian cập nhật cuối |

### Sheet 7: `Settings`
| Cột | Kiểu | Mô tả |
|---|---|---|
| `Key` | String | Khóa cấu hình (`teamName`, `teamLogoUrl`, `homePitch`, `teamDescription`, `foundedYear`, `positionWeights`) |
| `Value` | String | Giá trị cấu hình (chuỗi hoặc JSON) |
| `UpdatedAt` | ISO String | Thời gian cập nhật |

---

## 4. Danh sách API Endpoints (`POST` `action`)

| Action | Quyền | Mô tả |
|---|---|---|
| `auth.setupStatus` | Public | Kiểm tra hệ thống đã có tài khoản Admin chưa |
| `auth.setupInitialAdmin` | Public (chỉ khi 0 users) | Tạo tài khoản Admin đầu tiên |
| `auth.login` | Public | Đăng nhập, trả về token & user info |
| `auth.logout` | Authenticated | Thu hồi token hiện tại |
| `auth.me` | Authenticated | Lấy thông tin phiên hiện tại & cấu hình đội |
| `users.list` | Admin | Danh sách tài khoản |
| `users.create` | Admin | Tạo tài khoản mới |
| `users.update` | Admin | Đổi role, liên kết PlayerID, khóa/mở khóa, đặt lại mật khẩu |
| `dashboard.get` | Authenticated | Tổng hợp thống kê dashboard |
| `players.list` | Authenticated | Danh sách cầu thủ |
| `players.create` | Admin | Thêm cầu thủ |
| `players.update` | Admin | Sửa thông tin cầu thủ |
| `players.delete` | Admin | Xóa cầu thủ (và dọn liên kết rating/lineup/user) |
| `ranking.list` | Authenticated | Bảng xếp hạng kèm 7 chỉ số |
| `ranking.update` | Admin | Chấm/cập nhật điểm cầu thủ & tính lại Overall |
| `lineups.list` | Authenticated | Danh sách đội hình + cầu thủ đá chính & dự bị |
| `lineups.save` | Admin | Tạo mới hoặc cập nhật đội hình (validate không trùng cầu thủ) |
| `lineups.setActive` | Admin | Chọn đội hình đang sử dụng |
| `lineups.delete` | Admin | Xóa đội hình |
| `finance.list` | Authenticated | Lịch sử thu chi + tổng thu, tổng chi, số dư |
| `finance.create` | Admin | Tạo giao dịch mới |
| `finance.update` | Admin | Chỉnh sửa giao dịch + ghi `AuditLog` |
| `finance.cancel` | Admin | Hủy giao dịch (giữ nguyên record + ghi `AuditLog`) |
| `settings.get` | Authenticated | Đọc cấu hình đội bóng & trọng số vị trí |
| `settings.update` | Admin | Cập nhật thông tin đội & trọng số vị trí |

