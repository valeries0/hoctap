# Dự án Web Kit Multi

Tiếp tục bằng orchestrator/main.mjs của bộ kit với --project trỏ tới thư mục này. Xem docs/TIEN_DO.md và docs/TASKS.json khi đã có kế hoạch. QUY_TRINH.md là bản hướng dẫn chi tiết để đối chiếu hoặc làm thủ công. Nếu chỉnh tay, commit trước khi chạy lại. Dùng Node.js 22.12+ hoặc 24 LTS, Git và Docker Compose cho DB.

## Chạy lần đầu

Script tạo dự án đã sinh backend/.env riêng. Nếu vừa clone từ Git và chưa có file này, sao chép backend/.env.example thành backend/.env. Thay cả hai chỗ REPLACE_DB_PASSWORD bằng cùng một chuỗi hex ngẫu nhiên và dùng chuỗi khác cho JWT_SECRET. Có thể sinh từng chuỗi bằng lệnh sau.

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Cài và kiểm tra. Hai test API ban đầu và trang mẫu chạy được khi chưa mở DB.

```bash
npm ci --prefix backend
npm ci --prefix frontend
npm test --prefix backend
npm run build --prefix frontend
```

Khởi động PostgreSQL 16 để thử nút kiểm tra DB. Compose dùng volume theo tên dự án, cổng local 5434. Nếu cổng đang bận, đổi cả docker-compose.yml và DATABASE_URL. Không dùng chung DB với dự án khác.

```bash
docker compose --env-file backend/.env up -d --wait
cd backend
npx prisma generate
npm run dev
```

Mở terminal khác tại gốc dự án.

```bash
npm run dev --prefix frontend -- --strictPort
```

Truy cập http://localhost:5173 và bấm **Kiểm tra cả hai**. Xem Swagger tại http://localhost:4000/api/docs. Nếu cổng 4000 hoặc 5173 đã có EventHub, dừng server cũ trước. Khi đổi cổng nhớ sửa backend/.env, frontend/vite.config.js, frontend/playwright.config.js và khởi động lại.

## Sau khi thiết kế schema

Trong backend, chạy `npx prisma migrate dev --name init` khi có model đầu tiên. Các thay đổi tiếp theo dùng tên mô tả. Commit migration. Khi cài từ repo đã có migration dùng `npx prisma migrate deploy`. Thêm script db:seed và dữ liệu demo sau khi chốt nghiệp vụ. Mẫu ban đầu chưa có bảng, seed hay đăng nhập.

## Kiểm tra trình duyệt

Dừng cả hai dev server, giữ DB nếu luồng cần dữ liệu. Chạy từ gốc dự án. Chỉ cần cài Chromium một lần cho mỗi phiên bản Playwright.

```bash
cd frontend
npx playwright install chromium
npm run e2e
```

Playwright tự chạy hai server. Test ban đầu kiểm tra API qua proxy và tràn ngang ở ba kích thước. Thay test khi thay trang đầu. Khi có test ghi DB, cấu hình DATABASE_URL riêng cho test và chạy migration trước khi test. Dừng DB bằng `docker compose --env-file backend/.env down` tại gốc, volume được giữ lại.

## Test của pipeline

Bộ tạo dự án ghi riêng backend/.env.test, dùng schema webkit_test và JWT_SECRET độc lập. Sau khi clone, tự tạo lại file này từ cấu hình local, đổi tham số schema trong DATABASE_URL thành webkit_test. Dùng PostgreSQL cục bộ dành cho phát triển. Pipeline chạy migration đã có trên schema test, còn schema phát triển cần chạy migrate deploy trước khi demo ứng dụng. Dừng server trên 4000 và 5173 trước khi chạy Playwright. Ảnh chụp tự động ở frontend/test-results. Không commit thư mục này.
