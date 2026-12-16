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

Bộ demo có 593 tài khoản gồm 1 quản trị viên, 136 giảng viên (`DEMO_GV1` đến `DEMO_GV136`) và 456 sinh viên (`DEMO_SV1` đến `DEMO_SV456`). Có 11 khoa, 20 ngành, 21 bộ môn, 19 lớp hành chính và 300 lớp học phần. Dữ liệu gồm 321 ca học hằng tuần, 6.754 lượt đăng ký, 2.541 buổi học, 60.801 bản ghi điểm danh, 14.809 điểm thành phần, 3.738 thông báo điểm và 1.079 giao dịch giả lập cho sinh viên mới.

Các khóa D24, D25, D26 có lịch sử khác nhau ở mốc tháng 12/2026. Dùng `DEMO_SV73`, `DEMO_SV97`, `DEMO_SV121` để xem lần lượt 6, 4 và 2 kỳ gồm cả kỳ mở đăng ký. `DEMO_GV9` là cố vấn của `DEMO_SV73`. Số điện thoại đầu 000 và địa chỉ trong bộ mở rộng là giả lập. Không dùng để liên hệ.

Chạy lại seed để bổ sung dữ liệu sau khi áp dụng migration. Lần đầu mở rộng, hồ sơ mẫu trống được bổ sung nếu tên và vai trò vẫn khớp. Học phí mẫu chỉ được ghi nhận cho tài khoản sinh viên mới, không đánh dấu thanh toán cho tài khoản đã có. Chạy lại không đổi mật khẩu hoặc ghi đè điểm, hồ sơ và giao dịch.

Để xem hồ sơ mẫu, đăng nhập `DEMO_SV7` và mở **Hồ sơ**. Kiểm tra thông tin chung, địa chỉ và học vụ. Các trường số định danh và hộ chiếu được để trống. Khi demo chỉ dùng thông tin giả lập.

Các tài khoản tiêu biểu dưới đây dùng mật khẩu `DEMO_PASSWORD` ở lần tạo đầu tiên. Chạy lại seed với mật khẩu mới không đổi mật khẩu của tài khoản đã tạo.

| Vai trò | Mã đăng nhập | Email | Họ tên | Ghi chú dữ liệu |
|---|---|---|---|---|
| `ADMIN` | `DEMO_AD1` | `admin.demo@demo.hoctap.invalid` | Nguyễn Minh Quân | Quản trị tài khoản và phân công lớp |
| `TEACHER` | `DEMO_GV1` | `gv.ha.demo@demo.hoctap.invalid` | Trần Thu Hà | Phụ trách `DEMO_CS101`, `DEMO_CS102`, `DEMO_CS202`, `DEMO_CS210`, `DEMO_CS301` |
| `TEACHER` | `DEMO_GV2` | `gv.nam.demo@demo.hoctap.invalid` | Lê Hoàng Nam | Phụ trách `DEMO_CS103`, `DEMO_CS201`, `DEMO_CS203`, `DEMO_CS211`, `DEMO_CS307` |
| `STUDENT` | `DEMO_SV1` | `sv.huy.demo@demo.hoctap.invalid` | Phạm Gia Huy | Học `DEMO_CS101`, `DEMO_CS102`, `DEMO_CS201`, `DEMO_CS202` |
| `STUDENT` | `DEMO_SV2` | `sv.linh.demo@demo.hoctap.invalid` | Vũ Thảo Linh | Học `DEMO_CS101` (có bản công bố v1 và bản nháp v2), `DEMO_CS102` (thiếu điểm cuối kỳ), `DEMO_CS201` |
| `STUDENT` | `DEMO_SV3` | `sv.bao.demo@demo.hoctap.invalid` | Đặng Quốc Bảo | Học `DEMO_CS101`, `DEMO_CS201`, `DEMO_CS202` |
| `STUDENT` | `DEMO_SV4` | `sv.vy.demo@demo.hoctap.invalid` | Bùi Khánh Vy | Học `DEMO_CS101`, `DEMO_CS201` (có điểm `0`), `DEMO_CS203` |
| `STUDENT` | `DEMO_SV5` | `sv.anh.demo@demo.hoctap.invalid` | Hoàng Đức Anh | Học `DEMO_CS101` (có buổi chưa ghi điểm danh, v1 thiếu điểm cuối kỳ), `DEMO_CS202` |
| `STUDENT` | `DEMO_SV6` | `sv.truc.demo@demo.hoctap.invalid` | Ngô Thanh Trúc | Đã rút `DEMO_CS101` (bảo lưu lịch sử), đang học `DEMO_CS103`, `DEMO_CS201` |

Ba nhóm sinh viên 1–24, 25–48 và 49–72 lần lượt học các lớp `DEMO_CS301`–`DEMO_CS304`, `DEMO_CS305`–`DEMO_CS308` và `DEMO_CS309`–`DEMO_CS312` trong HK1 năm học 2026–2027. Các lớp `DEMO_CS210`–`DEMO_CS212` thuộc học kỳ trước và `DEMO_CS401`–`DEMO_CS403` thuộc học kỳ sau.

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

## 7. Thứ tự demo các luồng nghiệp vụ

Chuẩn bị trước khi demo: khởi động PostgreSQL, chạy `prisma migrate deploy` trên `schema=public`, chạy seed dữ liệu mẫu, rồi mở backend và frontend.

### Luồng 1: Đăng ký và sĩ số

1. Đăng nhập Giảng viên (`DEMO_GV1`), mở `/giang-day/lop` để xem danh sách lớp phụ trách, tạo một lớp học phần mới (mặc định ở trạng thái đóng) và bật **Mở đăng ký** trên trang chi tiết lớp.
2. Đăng xuất và đăng nhập với `DEMO_SV3` để thấy cả lớp đầy, lớp trùng lịch và lớp hợp lệ tại `/tim-lop`. Có thể thử luồng tự đăng ký tại `/dang-ky` bằng một tài khoản mới.
   - Kiểm tra các trạng thái điều kiện: lớp đầy (`DEMO_CS102`), lớp trùng lịch (`DEMO_CS103` trùng khung giờ thứ 2 với `DEMO_CS101`), lớp hợp lệ đang mở (`DEMO_CS203` hoặc lớp vừa tạo).
   - Đăng ký một lớp hợp lệ, tải lại trang để đối chiếu sĩ số và kiểm tra lịch tuần tại `/thoi-khoa-bieu`.
   - Thử rút lớp khi lớp còn mở (lớp biến mất khỏi `/lop-cua-toi` và thời khóa biểu).
3. Đăng nhập `DEMO_SV6`. Thử đăng ký lại `DEMO_CS101` khi vẫn học `DEMO_CS103` để thấy cảnh báo trùng lịch. Rút khỏi `DEMO_CS103` rồi đăng ký lại `DEMO_CS101` để kiểm chứng việc khôi phục lịch sử bảo lưu.

### Luồng 2: Điểm danh

#### Quét mã QR

1. Mở hai phiên đăng nhập độc lập, chẳng hạn cửa sổ thường và cửa sổ riêng tư. Trong phiên giảng viên `DEMO_GV1`, mở **Lớp dạy → DEMO_CS301 → Điểm danh**, chọn buổi **15/12/2026** và bấm **Chiếu mã QR**. Đây là buổi để trống khi tạo dữ liệu mẫu.
2. Trong phiên sinh viên `DEMO_SV7`, chọn **Trang chủ → Quét QR**. Bấm **Mở camera** hoặc **Chọn ảnh QR**. Kiểm tra tên lớp và ngày học rồi bấm **Xác nhận điểm danh**. Có thể thử trên một máy bằng cách chụp riêng vùng mã ở cửa sổ giảng viên và chọn ảnh đó ở cửa sổ sinh viên.
3. Thử quét lại khi mã còn hiệu lực để kiểm tra mỗi sinh viên chỉ được tính có mặt một lần. Sinh viên đã được đánh dấu vắng hoặc có phép cần liên hệ giảng viên để sửa.
4. Kiểm tra số người có mặt trên màn hình giảng viên, bấm **Đóng điểm danh QR**, rồi đối chiếu trạng thái của `DEMO_SV7` trong danh sách. Mã hết hạn sau 5 phút. **Cấp mã mới** làm mã trước đó mất hiệu lực ngay.

Camera trong trình duyệt cần HTTPS hoặc `localhost` và quyền truy cập camera. Nếu dùng ứng dụng camera của điện thoại để mở liên kết trực tiếp, giảng viên cần mở web bằng địa chỉ mà điện thoại cũng truy cập được trước khi chiếu mã. Địa chỉ `localhost` trong liên kết trên điện thoại trỏ về chính điện thoại.

#### Điểm danh thủ công

1. Đăng nhập Giảng viên (`DEMO_GV1`), mở lớp `DEMO_CS101` → tab **Điểm danh**.
2. Chọn buổi có sẵn (ví dụ `2026-09-28` có ô chưa ghi nhận của `DEMO_SV5`) hoặc tạo buổi điểm danh mới trong khoảng ngày học của lớp, đánh dấu **Có mặt / Vắng / Có phép** và lưu.
3. Đăng nhập Sinh viên (`DEMO_SV5` hoặc `DEMO_SV1`), mở `/lop-cua-toi` → `DEMO_CS101` → tab **Điểm danh** để xác nhận số buổi Có mặt, Vắng, Có phép và Chưa ghi nhận hiển thị khớp.

### Luồng 3: Điểm, công bố, thông báo và thống kê

1. Đăng nhập Giảng viên (`DEMO_GV1`), mở lớp `DEMO_CS101` → tab **Bảng điểm**:
   - Xem cấu hình trọng số (tổng đúng 100%), cập nhật điểm nháp (phân biệt điểm `0` với ô trống; có thể đối chiếu thêm điểm `0` của `DEMO_SV4` ở `DEMO_CS201` bằng `DEMO_GV2`) và lưu.
   - Khi lớp ở trạng thái có thay đổi chưa công bố lại (`CHANGED`), đăng nhập `DEMO_SV2` hoặc `DEMO_SV5` mở tab **Kết quả** để kiểm chứng sinh viên chỉ thấy bản công bố v1, không rò điểm nháp.
2. Quay lại Giảng viên `DEMO_GV1`, bấm **Công bố lại**.
3. Đăng nhập Sinh viên (`DEMO_SV2` hoặc `DEMO_SV5`), kiểm tra biểu tượng chuông và trang `/thong-bao`, đánh dấu đã đọc và mở sang tab **Kết quả** để xem snapshot mới.
4. Quay lại Giảng viên `DEMO_GV1`, mở lớp `DEMO_CS301` → **Thống kê**. Phổ điểm của lớp có dữ liệu ở cả sáu khoảng `[0, 4)`, `[4, 5)`, `[5, 7)`, `[7, 8)`, `[8, 9)` và `[9, 10]`. Chọn một cột để lọc danh sách sinh viên. Khoảng cuối bao gồm cả điểm 10.
5. Bấm **Xuất Excel** để tải tệp `.xlsx`. Mở Dashboard (`/`), chọn năm học và học kỳ rồi chọn một cột trên bảng phổ điểm để lọc các lớp.

### Luồng 4 — Tổ chức đào tạo và lớp hành chính

1. Dùng `DEMO_AD1` mở **Tổ chức đào tạo** tại `/quan-tri/to-chuc`. Khoa Công nghệ thông tin có hai ngành Kỹ thuật phần mềm và Hệ thống thông tin. Các tab cho phép tạo khoa, ngành, bộ môn, lớp hành chính và phân công giảng viên, sinh viên, lớp học phần. Tại tab **Giảng viên**, chọn **Phân công** cho `DEMO_GV1`, giữ nguyên khoa Công nghệ thông tin và đánh dấu cả Web lẫn Cơ sở dữ liệu. Bộ demo khởi tạo mới chọn sẵn cả hai. Bản nâng cấp giữ nguyên phân công hiện có.
2. Tìm `DEMO_GV1` trong tab **Giảng viên**. Giảng viên này thuộc Bộ môn Web của Khoa Công nghệ thông tin, đồng thời dạy `DEMO_CS102` của Bộ môn Cơ sở dữ liệu thuộc Khoa Khoa học dữ liệu cho sinh viên ngành Kỹ thuật phần mềm.
3. Mở **Lớp hành chính** tại `/lop-hanh-chinh`. Đối chiếu danh sách dưới đây trên ba vai trò. Quản trị viên thấy cả ba lớp, cố vấn thấy các lớp mình phụ trách, sinh viên chỉ thấy lớp mình. Có thể tìm thành viên theo mã hoặc họ tên.

| Lớp | Ngành | Cố vấn | Sinh viên |
|---|---|---|---|
| `DEMO_D25PM01` | Kỹ thuật phần mềm | `DEMO_GV1` | `DEMO_SV1` đến `DEMO_SV24` |
| `DEMO_D25DL01` | Khoa học dữ liệu | `DEMO_GV2` | `DEMO_SV25` đến `DEMO_SV48` |
| `DEMO_D25MM01` | Mạng máy tính | `DEMO_GV8` | `DEMO_SV49` đến `DEMO_SV72` |

Đăng ký sinh viên bắt buộc chọn ngành. Tạo tài khoản giảng viên bắt buộc chọn khoa. Khi đổi vai trò, cũng phải chọn ngành hoặc khoa tương ứng. Với tài khoản cũ chưa phân công, quản trị viên có thể bổ sung tại **Tổ chức đào tạo**. Cố vấn phải là giảng viên đang hoạt động thuộc khoa quản lý ngành. Hãy chuyển nhiệm vụ cố vấn trước khi đổi khoa, đổi vai trò hoặc khóa tài khoản này.

### Luồng 5 — Gửi và xử lý phản hồi

1. Dùng `DEMO_SV7` mở **Phản hồi** tại `/phan-hoi`, bấm **Thêm mới**, chọn chủ đề, chọn **Bộ môn Web**, nhập nội dung và gửi. Có thể đính kèm tối đa 5 tệp PDF, PNG hoặc JPEG, mỗi tệp tối đa 5 MB.
2. Kiểm tra chuông của `DEMO_GV1` và `DEMO_GV3`. Hai giảng viên thuộc Bộ môn Web đều nhận thông báo. `DEMO_GV4` cùng khoa nhưng khác bộ môn nên không nhận được phiếu này.
3. Dùng `DEMO_GV1` trả lời. Mở thông báo của `DEMO_SV7` để xem nội dung, người trả lời và thời gian. Mỗi phiếu có một câu trả lời.
4. Dùng tài khoản giảng viên gửi báo cáo tới **Phòng quản lý hệ thống** và kiểm tra bằng `DEMO_AD1`. Nếu gửi đến khoa, các giảng viên đang hoạt động thuộc khoa đó nhận thông báo, trừ người gửi.

### Luồng 6 — Thông báo lớp và tài liệu học tập

1. Dùng `DEMO_GV1` mở **Lớp hành chính → Thông báo lớp → Đăng thông báo**. Nhập tiêu đề, nội dung và tùy chọn một tệp dưới 10 MB.
2. Mở **Lớp dạy → DEMO_CS301 → Tài liệu → Chia sẻ tài liệu**. Chọn một tệp dưới 50 MB, nhập liên kết HTTP(S) hoặc dùng cả hai. Có thể kèm lời nhắn.
3. Dùng `DEMO_SV7` mở chuông để đọc thông báo và tải tệp. Chuông tự cập nhật mỗi 30 giây khi trang hoạt động. Khi rút lớp, sinh viên mất quyền tải học liệu của lớp đó.
4. **Tài liệu học tập** tại `/tai-lieu-hoc-tap` có tìm kiếm và bộ lọc theo nguồn. Thư viện chung có tám tệp mẫu, bao gồm HTTP, truy vấn SQL và kế hoạch ôn tập. Dùng `DEMO_AD1` để bổ sung tài liệu thư viện.

### Luồng 7 — Xét duyệt và đăng nhập

1. Sinh viên đăng ký ở `/dang-ky`, chờ duyệt rồi mới đăng nhập được. Quản trị viên mở **Tài khoản → Trạng thái → Chờ duyệt → Xét duyệt**. Có thể duyệt lại hồ sơ đã từ chối. Các tài khoản có trước khi nâng cấp giữ trạng thái hoạt động hoặc bị khóa như cũ.
2. Đăng nhập cùng tài khoản ở hai trình duyệt. Chọn **Giữ phiên trước** để hủy đăng nhập mới hoặc **Đăng nhập tại đây** để chuyển phiên. Vé xác nhận có hạn 2 phút. Token cũ bị thu hồi ngay khi chuyển. Trang cũ tự kiểm tra sau mỗi 5 giây và khi lấy lại tiêu điểm.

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

## Cập nhật mới

### 1. Hẹn lịch tự động công bố bảng điểm
- Giảng viên phụ trách có thể đặt lịch, ghi đè thời điểm hoặc hủy lịch tự động công bố cho bảng điểm đã lưu qua `PUT /api/classes/{id}/publication-schedule`.
- Các thay đổi sau sẽ hủy lịch hẹn.
  - Phiên bản bảng điểm (`gradeVersion`) thay đổi (cập nhật trọng số/thành phần điểm, điểm số hoặc danh sách sinh viên trong lớp).
  - Giảng viên phụ trách thay đổi, tài khoản giảng viên bị khóa hoặc giảng viên thực hiện công bố thủ công.
- Thời điểm hẹn được lưu ở chuẩn **UTC** và hiển thị/nhập trên giao diện theo múi giờ **GMT+7** (giờ Việt Nam).
- Sau khi máy chủ khởi động lại, tác vụ quét nền mỗi **2 giây** sẽ tự động xử lý và công bố bù các lịch đã đến hạn.

### 2. Thời khóa biểu theo tuần (Giảng viên & Sinh viên)
- Phản hồi `TimetableResponse` bổ sung `startsOn` và `endsOn` (`YYYY-MM-DD`) cho từng học kỳ trong `terms`.
- Danh sách chọn tuần trên giao diện cho cả hai vai trò gom theo từng học kỳ, chạy từ thứ Hai của tuần chứa ngày học đầu tiên đến tuần chứa ngày học cuối cùng của các lớp liên quan, đồng thời hỗ trợ chọn ngày trực tiếp bằng bộ chọn ngày chuẩn của trình duyệt.

### 3. Tìm kiếm không phân biệt dấu tiếng Việt
- Hỗ trợ tìm kiếm không phân biệt dấu (bao gồm cả chữ `đ`/`Đ`) khi tìm lớp học phần, người dùng, tài liệu học tập, phản hồi và danh sách sinh viên của lớp.

### 4. Thư viện tài liệu & Quản lý người dùng
- Tài liệu thư viện tự động gán bìa sách có màu và phân loại theo tiêu đề.
- Danh sách quản lý người dùng gom nhóm các tài khoản đang chờ duyệt lên đầu trang để xử lý nhanh hơn.

### Tín chỉ, học phí và tiến trình

Sau khi cập nhật mã nguồn, chạy `npm ci`, `npx prisma generate` và `npx prisma migrate deploy` trong `backend`. Migration gán ngẫu nhiên 2–4 tín chỉ cho lớp cũ, giữ nguyên dữ liệu khác. Các lớp tạo mới cần số tín chỉ nguyên dương. Quản trị viên vào **Tổ chức đào tạo → Ngành** để thiết lập tổng tín chỉ của từng ngành, mặc định 130.

- **Tài chính → Công nợ** hiển thị giá từng lớp và số đã nộp, còn nợ từng kỳ. Giá mặc định 800.000 đồng/tín chỉ. Nút thanh toán mở giao dịch giả lập của phần chưa đóng. Đóng hộp thoại giữ giao dịch chờ, có thể mở lại hoặc hủy ở **Lịch sử giao dịch**. Giao dịch thành công không thể hủy và không chuyển tiền thật.
- **Tài chính** của quản trị viên cho phép lọc năm học, học kỳ và đổi đơn giá cho các khoản chưa trả. Đổi giá sẽ hủy các giao dịch đang chờ theo đơn giá cũ. Đăng ký hoặc rút lớp hủy giao dịch chờ của sinh viên trong kỳ đó. Rút lớp đã trả vẫn giữ lịch sử và không tự hoàn tiền. Đăng ký lại đúng lớp đó không thu lần hai.
- **Tiến trình học tập** liệt kê lớp đã kết thúc trước ngày hiện tại ở Việt Nam, bỏ qua lớp đã rút. Tín chỉ tích lũy dựa trên kết quả đạt ở bản công bố hiện hành. **Công nhận kết quả học tập** xuất PDF theo lớp hoặc học kỳ có điểm công bố. Đây là mẫu tham khảo, chưa ký xác nhận. Cố vấn mở **Lớp hành chính**, chọn sinh viên để xem thông tin cơ bản và số tín chỉ tích lũy.
- Nút cạnh ô tìm lớp mở bộ lọc chung theo năm học, học kỳ và trạng thái đăng ký. Trên điện thoại, nhập từ khóa ngay trong hộp lọc.
- Tại **Tài khoản**, quản trị viên có thể tạo liên kết đặt lại mật khẩu cho giảng viên hoặc sinh viên đã duyệt, chưa khóa. Chuyển riêng cho chủ tài khoản. Liên kết dùng một lần trong 15 phút. Cấp lại sẽ làm mất hiệu lực liên kết trước. Đặt lại thành công thu hồi phiên đăng nhập hiện hành.

### Lịch thi

Giảng viên mở **Lịch thi → Tạo lịch thi** hoặc bấm **Tạo lịch thi** ngay trong trang lớp đang phụ trách. Chọn ngày sau khi lớp kết thúc, giờ, hình thức và phòng. Nút **Đổi** gợi ý phòng khác theo mẫu 123-A1. Đợt thi được đánh số theo thứ tự tạo trong từng lớp. Lịch hiển thị ngay khi tạo.

Sinh viên xem **Lịch thi** để tra ngày, phòng, kết quả và công nợ. Trang tự chọn kỳ có lớp đang diễn ra, sau đó ưu tiên kỳ gần nhất đã bắt đầu, hoặc kỳ sắp tới nếu chưa có kỳ nào bắt đầu. Dùng **Xóa bộ lọc** để tìm trong tất cả các kỳ. Chỉ khi đợt thi đã qua ngày thi theo giờ Việt Nam và lớp đã công bố điểm thì lịch thi mới hiển thị điểm và KQHT. Điểm và KQHT của từng đợt dùng chung điểm tổng kết và trạng thái đạt trong lần công bố hiện hành của lớp. Công nợ xét toàn kỳ, kể cả lớp chưa có lịch. Chỉ sinh viên thấy thông tin cá nhân này.

Migration `20261216000700_exams` thêm bảng Exam. Seed bổ sung lịch thi cho lớp mẫu chưa có lịch. Với dữ liệu demo mặc định, có 343 lịch qua 6 kỳ. Thử `DEMO_SV73` để xem nhiều kỳ và `DEMO_GV9` để tạo lịch theo lớp.
