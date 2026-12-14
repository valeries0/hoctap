# hoctap

Ứng dụng web full-stack quản lý lớp học phần và kết quả học tập, hỗ trợ ba vai trò: Sinh viên (`STUDENT`), Giảng viên (`TEACHER`) và Quản trị viên (`ADMIN`).

- **Backend**: Express 5 (CommonJS), Zod 4, Prisma 6, PostgreSQL 16, bcryptjs, JWT, Swagger OpenAPI 3.0.3.
- **Frontend**: React 19, Vite 8, Tailwind CSS 4, TanStack Query, React Router, Radix UI, Lucide.

## 1. Yêu cầu môi trường

- **Node.js**: 22.12+ hoặc 24 LTS
- **Git**
- **Docker Compose** (chạy PostgreSQL 16 cục bộ, cổng `127.0.0.1:5434`)

## 2. Cấu hình biến môi trường

Không commit các file `.env*` chứa cấu hình cục bộ hay bí mật (đã được loại trừ trong `.gitignore`, chỉ giữ `backend/.env.example`).

Nếu mới clone dự án và chưa có `backend/.env`, sao chép từ `backend/.env.example`:

```bash
cp backend/.env.example backend/.env
```

Các biến trong `backend/.env`:

| Biến | Mục đích | Ghi chú |
|---|---|---|
| `PORT` | Cổng API backend | Mặc định `4000` |
| `CLIENT_URL` | Origin frontend cho CORS | Mặc định `http://localhost:5173` |
| `POSTGRES_PASSWORD` | Mật khẩu PostgreSQL cho Compose | Thay `REPLACE_DB_PASSWORD` bằng chuỗi ngẫu nhiên cục bộ |
| `DATABASE_URL` | Chuỗi kết nối PostgreSQL | Dùng cùng mật khẩu trên, cổng `127.0.0.1:5434`, `schema=public` |
| `JWT_SECRET` | Khóa ký JWT (HS256) | Dùng chuỗi ngẫu nhiên khác với `POSTGRES_PASSWORD` |

Sinh chuỗi hex ngẫu nhiên cho từng bí mật tại máy cục bộ:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

## 3. Cài đặt và khởi tạo cơ sở dữ liệu

Cài đặt dependency bằng `npm ci` (không sửa `package.json` hay lockfile):

```bash
npm ci --prefix backend
npm ci --prefix frontend
```

Khởi động PostgreSQL 16 bằng Docker Compose từ gốc dự án (volume `pgdata` riêng theo dự án):

```bash
docker compose --env-file backend/.env up -d --wait
```

Sinh Prisma Client, kiểm tra schema và áp dụng migration lên cơ sở dữ liệu phát triển (`schema=public`, không reset DB):

```bash
cd backend
npx prisma generate
npx prisma validate
npx prisma migrate deploy
```

Khi cần dừng PostgreSQL (giữ nguyên dữ liệu trong volume):

```bash
docker compose --env-file backend/.env down
```

## 4. Khởi tạo dữ liệu demo (Seed trực tiếp)

Script `backend/prisma/seed.js` chạy trực tiếp bằng Node (không cần thêm script vào `package.json`), an toàn khi chạy lặp lại (idempotent theo namespace, không ghi đè tài khoản thật và không reset DB).

1. Tạo file cục bộ `backend/.env.demo` (chỉ lưu trên máy, không commit) chứa mật khẩu demo tự đặt (tối thiểu 8 ký tự, tối đa 72 byte UTF-8) và tùy chọn namespace (mặc định `DEMO`):

```env
DEMO_PASSWORD=<tu-dat-mat-khau-demo-cuc-bo>
DEMO_NAMESPACE=DEMO
```

2. Chạy seed trực tiếp tại thư mục `backend` (script chỉ in mã tài khoản và email, không in mật khẩu):

```bash
cd backend
node --env-file=.env.demo prisma/seed.js
```

### Tài khoản demo theo mã (namespace mặc định `DEMO`)

Các tài khoản dưới đây dùng mật khẩu `DEMO_PASSWORD` ở lần tạo đầu tiên. Chạy lại seed với mật khẩu mới không đổi mật khẩu của tài khoản đã tạo.

| Vai trò | Mã đăng nhập | Email | Họ tên | Ghi chú dữ liệu |
|---|---|---|---|---|
| `ADMIN` | `DEMO_AD1` | `admin.demo@demo.hoctap.invalid` | Nguyễn Minh Quân | Quản trị tài khoản và phân công lớp |
| `TEACHER` | `DEMO_GV1` | `gv.ha.demo@demo.hoctap.invalid` | Trần Thu Hà | Phụ trách `DEMO_CS101`, `DEMO_CS102`, `DEMO_CS202` |
| `TEACHER` | `DEMO_GV2` | `gv.nam.demo@demo.hoctap.invalid` | Lê Hoàng Nam | Phụ trách `DEMO_CS103`, `DEMO_CS201`, `DEMO_CS203` |
| `STUDENT` | `DEMO_SV1` | `sv.huy.demo@demo.hoctap.invalid` | Phạm Gia Huy | Học `DEMO_CS101`, `DEMO_CS102`, `DEMO_CS201`, `DEMO_CS202` |
| `STUDENT` | `DEMO_SV2` | `sv.linh.demo@demo.hoctap.invalid` | Vũ Thảo Linh | Học `DEMO_CS101` (có bản công bố v1 và bản nháp v2), `DEMO_CS102` (thiếu điểm cuối kỳ), `DEMO_CS201` |
| `STUDENT` | `DEMO_SV3` | `sv.bao.demo@demo.hoctap.invalid` | Đặng Quốc Bảo | Học `DEMO_CS101`, `DEMO_CS201`, `DEMO_CS202` |
| `STUDENT` | `DEMO_SV4` | `sv.vy.demo@demo.hoctap.invalid` | Bùi Khánh Vy | Học `DEMO_CS101`, `DEMO_CS201` (có điểm `0`), `DEMO_CS203` |
| `STUDENT` | `DEMO_SV5` | `sv.anh.demo@demo.hoctap.invalid` | Hoàng Đức Anh | Học `DEMO_CS101` (có buổi chưa ghi điểm danh, v1 thiếu điểm cuối kỳ), `DEMO_CS202` |
| `STUDENT` | `DEMO_SV6` | `sv.truc.demo@demo.hoctap.invalid` | Ngô Thanh Trúc | Đã rút `DEMO_CS101` (bảo lưu lịch sử), đang học `DEMO_CS103`, `DEMO_CS201` |

Các lớp demo tiêu biểu:

- `DEMO_CS101` (HK1 `2026-2027`, mở, `DEMO_GV1`): 5 SV đang học, `DEMO_SV6` đã rút, 3 buổi điểm danh, đã công bố v1 và có chỉnh sửa nháp (`CHANGED`).
- `DEMO_CS102` (HK1 `2026-2027`, mở, `DEMO_GV1`): sĩ số 2/2 (đã đầy), có điểm nháp chưa công bố (`UNPUBLISHED`).
- `DEMO_CS103` (HK1 `2026-2027`, mở, `DEMO_GV2`): Thứ 2 `09:00–11:00`, trùng lịch với `DEMO_CS101` (`08:00–10:00`).
- `DEMO_CS201` (HK2 `2025-2026`, đóng, `DEMO_GV2`): đã công bố lại v2 (`PUBLISHED`), có điểm `0` thực tế.
- `DEMO_CS202` (HK2 `2025-2026`, đóng, `DEMO_GV1`): đã công bố v1 (`PUBLISHED`).
- `DEMO_CS203` (HK2 `2026-2027`, mở, `DEMO_GV2`): lớp mở cho học kỳ mới.

## 5. Chạy ứng dụng và Swagger

Mở hai terminal tại gốc dự án:

Terminal 1 — Backend API (`http://localhost:4000`):

```bash
npm run dev --prefix backend
```

Terminal 2 — Frontend Vite (`http://localhost:5173`, proxy `/api` sang `http://localhost:4000`):

```bash
npm run dev --prefix frontend -- --strictPort
```

Các địa chỉ chính:

- Ứng dụng web: `http://localhost:5173`
- Tài liệu OpenAPI / Swagger UI: `http://localhost:4000/api/docs`
- Kiểm tra sức khỏe dịch vụ và DB: `http://localhost:4000/api/health`, `http://localhost:4000/api/health/db`

Nếu đổi cổng mặc định (`4000` hoặc `5173`), cần cập nhật đồng bộ `backend/.env`, `frontend/vite.config.js` và `frontend/playwright.config.js` rồi khởi động lại.

## 6. Build và kiểm thử

### 6.1. Build frontend

```bash
npm run build --prefix frontend
```

### 6.2. Cấu hình cơ sở dữ liệu kiểm thử riêng (`webkit_test`)

Các bộ kiểm thử ghi DB bắt buộc `DATABASE_URL` trỏ đúng tới schema `webkit_test` (không dùng `schema=public` và không reset DB). Mỗi test tạo fixture với mã ngẫu nhiên và tự dọn theo ID sau khi chạy.

Tạo file cục bộ `backend/.env.test` (không commit) dựa trên `backend/.env`:

- Giữ cùng `POSTGRES_PASSWORD`, đổi tham số cuối của `DATABASE_URL` thành `?schema=webkit_test`.
- Đặt `JWT_SECRET` độc lập với môi trường phát triển.

Áp dụng migration lên schema `webkit_test`:

```bash
cd backend
set -a; source .env.test; set +a
npx prisma migrate deploy
```

### 6.3. Kiểm thử backend (`node:test`)

Chạy từ thư mục `backend` sau khi nạp `backend/.env.test`:

```bash
cd backend
set -a; source .env.test; set +a
npm test
```

### 6.4. Cài Chromium và chạy E2E (Playwright)

Cài trình duyệt Chromium cho Playwright (chỉ cần thực hiện một lần cho mỗi phiên bản Playwright):

```bash
npx --prefix frontend playwright install chromium
```

Trước khi chạy E2E:

- Dừng các dev server đang chiếm cổng `4000` và `5173` (Playwright tự khởi động backend và frontend theo `frontend/playwright.config.js`), nhưng vẫn giữ PostgreSQL chạy.
- Nạp `backend/.env.test` vào tiến trình cha để cả fixture Playwright lẫn server backend con đều kế thừa `DATABASE_URL` (`schema=webkit_test`) và `JWT_SECRET` kiểm thử:

```bash
set -a; source backend/.env.test; set +a
npm run e2e --prefix frontend
```

Bộ E2E kiểm tra giao diện ở ba kích thước `375px`, `768px`, `1280px`; ảnh chụp màn hình được lưu tại `frontend/test-results/` (không commit).

## 7. Thứ tự demo ba luồng nghiệp vụ

Chuẩn bị trước khi demo: khởi động PostgreSQL, chạy `prisma migrate deploy` trên `schema=public`, chạy seed dữ liệu mẫu, rồi mở backend và frontend.

### Luồng 1: Đăng ký và sĩ số

1. Đăng nhập Giảng viên (`DEMO_GV1`), mở `/giang-day/lop` để xem danh sách lớp phụ trách, tạo một lớp học phần mới (mặc định ở trạng thái đóng) và bật **Mở đăng ký** trên trang chi tiết lớp.
2. Đăng xuất và đăng nhập với `DEMO_SV3` để thấy cả lớp đầy, lớp trùng lịch và lớp hợp lệ tại `/tim-lop`. Có thể thử luồng tự đăng ký tại `/dang-ky` bằng một tài khoản mới.
   - Kiểm tra các trạng thái điều kiện: lớp đầy (`DEMO_CS102`), lớp trùng lịch (`DEMO_CS103` trùng khung giờ thứ 2 với `DEMO_CS101`), lớp hợp lệ đang mở (`DEMO_CS203` hoặc lớp vừa tạo).
   - Đăng ký một lớp hợp lệ, tải lại trang để đối chiếu sĩ số và kiểm tra lịch tuần tại `/thoi-khoa-bieu`.
   - Thử rút lớp khi lớp còn mở (lớp biến mất khỏi `/lop-cua-toi` và thời khóa biểu).
3. Đăng nhập `DEMO_SV6`. Thử đăng ký lại `DEMO_CS101` khi vẫn học `DEMO_CS103` để thấy cảnh báo trùng lịch. Rút khỏi `DEMO_CS103` rồi đăng ký lại `DEMO_CS101` để kiểm chứng việc khôi phục lịch sử bảo lưu.

### Luồng 2: Điểm danh

1. Đăng nhập Giảng viên (`DEMO_GV1`), mở lớp `DEMO_CS101` → tab **Điểm danh**.
2. Chọn buổi có sẵn (ví dụ `2026-09-28` có ô chưa ghi nhận của `DEMO_SV5`) hoặc tạo buổi điểm danh mới trong khoảng ngày học của lớp, đánh dấu **Có mặt / Vắng / Có phép** và lưu.
3. Đăng nhập Sinh viên (`DEMO_SV5` hoặc `DEMO_SV1`), mở `/lop-cua-toi` → `DEMO_CS101` → tab **Điểm danh** để xác nhận số buổi Có mặt, Vắng, Có phép và Chưa ghi nhận hiển thị khớp.

### Luồng 3: Điểm, công bố, thông báo và thống kê

1. Đăng nhập Giảng viên (`DEMO_GV1`), mở lớp `DEMO_CS101` → tab **Bảng điểm**:
   - Xem cấu hình trọng số (tổng đúng 100%), cập nhật điểm nháp (phân biệt điểm `0` với ô trống; có thể đối chiếu thêm điểm `0` của `DEMO_SV4` ở `DEMO_CS201` bằng `DEMO_GV2`) và lưu.
   - Khi lớp ở trạng thái có thay đổi chưa công bố lại (`CHANGED`), đăng nhập `DEMO_SV2` hoặc `DEMO_SV5` mở tab **Kết quả** để kiểm chứng sinh viên chỉ thấy bản công bố v1, không rò điểm nháp.
2. Quay lại Giảng viên `DEMO_GV1`, bấm **Công bố lại**.
3. Đăng nhập Sinh viên (`DEMO_SV2` hoặc `DEMO_SV5`), kiểm tra biểu tượng chuông và trang `/thong-bao`, đánh dấu đã đọc và mở sang tab **Kết quả** để xem snapshot mới.
4. Quay lại Giảng viên `DEMO_GV1`, mở tab **Thống kê** (4 chỉ số KPI, biểu đồ phổ điểm lọc danh sách sinh viên), bấm **Xuất Excel** tải tệp `.xlsx`, và kiểm tra Dashboard (`/`) với bộ lọc năm học/học kỳ.

## 8. Kiểm tra phân quyền và thu hồi phiên

Không chỉ kiểm tra việc ẩn nút trên giao diện; kiểm chứng cả bảo vệ URL lẫn cưỡng chế quyền tại API (qua Swagger `http://localhost:4000/api/docs` hoặc `curl` kèm `Authorization: Bearer <token>`).

1. **Bảo vệ URL và phạm vi vai trò trên giao diện**:
   - Khách truy cập `/giang-day/lop` hoặc `/quan-tri` bị chuyển về `/dang-nhap`.
   - Sinh viên (`DEMO_SV1`) truy cập `/giang-day/lop`, `/quan-tri` hoặc chi tiết lớp không theo học bị từ chối.
   - Giảng viên (`DEMO_GV1`) không quản lý được lớp của `DEMO_GV2` (`DEMO_CS103`, `DEMO_CS201`) và không truy cập được `/quan-tri`.
   - Quản trị viên (`DEMO_AD1`) thao tác tại `/quan-tri`, `/quan-tri/tai-khoan`, `/quan-tri/lop-hoc-phan` (tạo tài khoản GV/Admin, phân công lớp, khóa/mở, đổi vai trò) nhưng bị chặn tự khóa/tự hạ quyền và không xem được bảng điểm cá nhân hay điểm danh chi tiết của lớp.
2. **Kiểm tra trực tiếp trên API**:
   - Gửi thêm trường `role` vào `POST /api/auth/register` → trả `400 VALIDATION`.
   - Token Sinh viên gọi `GET /api/admin/users`, `POST /api/classes`, `GET /api/classes/:id/students` hoặc `GET /api/classes/:id/grades` → trả `403 FORBIDDEN`.
   - Token `DEMO_GV1` gọi `GET /api/classes/:id/grades` hoặc `GET /api/classes/:id/grades.xlsx` của lớp thuộc `DEMO_GV2` → trả `403 FORBIDDEN`.
   - Token `DEMO_AD1` gọi `GET /api/classes/:id/grades`, `GET /api/classes/:id/students` hoặc `GET /api/timetable` → trả `403 FORBIDDEN`.
   - Gọi `PUT /api/notifications/:id/read` với thông báo thuộc người dùng khác → trả `404 NOT_FOUND`.
3. **Thu hồi phiên và chuyển giao quyền tức thì**:
   - Sau khi gọi `POST /api/auth/logout`, đổi mật khẩu (`PUT /api/me/password`), hoặc bị Quản trị viên khóa/đổi vai trò (`PATCH /api/admin/users/:id`), dùng lại token cũ gọi `GET /api/me` → trả `401 UNAUTHENTICATED`.
   - Sau khi Quản trị viên phân công lại lớp (`PUT /api/admin/classes/:id/teacher`) sang giảng viên khác, giảng viên cũ lập tức nhận `403 FORBIDDEN` khi thao tác trên lớp đó.
