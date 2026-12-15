# Kiến trúc và tích hợp

## Hiện trạng và đích đến

Repo có Express 5 CommonJS tách `app.js` và `server.js`, Helmet, CORS, JSON 1 MB, Swagger, `/api/health`, `/api/health/db`, `HttpError`, `parse`, singleton Prisma và Ctx. Schema chưa có model. Frontend có React 19, Vite 8, Tailwind 4, BrowserRouter, QueryClientProvider, Axios `/api`, `cn`, Button, Inter, Radix và Lucide. Trang và smoke test chỉ kiểm tra kết nối. Chưa có chức năng học vụ, migration, seed, TASKS hay API_CONTRACT trước kế hoạch này.

Giữ Vite proxy → Express → route Zod → service → Prisma 6 → PostgreSQL 16. JavaScript hai khoảng trắng, nháy đơn, chấm phẩy. Không thay package, lockfile hoặc cấu hình. Không dùng `/uploads`. Dùng Node built-in để tạo ZIP/OOXML Excel vì template không có thư viện Excel. Không đổi đuôi CSV. Không có worker ngoài hoặc dịch vụ thông báo bên thứ ba.

## Ranh giới module

- `src/app.js` giữ health, docs, middleware lỗi cuối. Mount `routes/index.js` tại `/api`. Các route con export Express Router, khai báo đường dẫn tương đối `/api`, định nghĩa lớp cụ thể trước route động. Tích hợp theo hai đợt bằng registry tường minh, không require file chưa tồn tại. Mỗi đợt cập nhật OpenAPI. `server.js` chỉ nạp môi trường và listen.
- `middlewares/auth.js` export `authenticate`, `allow(...roles)`. Xác thực Bearer HS256, kiểm `sub`, `sid`, hạn JWT và Session sống, đọc người dùng hiện tại, đặt `req.user={id,role,sessionId}`. `services/permissions.js` export `requireUser(tx,actor,roles)`, `requireTeacher(tx,actor,classId)`, `requireEnrollment(tx,actor,classId)`. Trả bản ghi được phép, kiểm role, session, khóa và quan hệ trong cùng giao dịch với thao tác nhạy cảm. Không nhận actor từ body. Dùng select cụ thể và DTO theo API.
- `services/locking.js` export `withTransaction(fn)`, `lockUser(tx,id)`, `lockClass(tx,id)`. Dùng interactive transaction ReadCommitted và `SELECT ... FOR UPDATE` tham số hóa. Với nhiều khóa lấy User theo ID tăng dần trước CourseClass theo ID tăng dần, kiểm lại điều kiện sau khóa. Khóa actor khi ghi cần chống đổi quyền, khóa cả đối tượng khi thay quyền/phân công. Không gọi mạng, bcrypt hay tạo Excel trong khóa. Retry hữu hạn lỗi transaction có thể retry, hết lượt trả CONCURRENT_UPDATE. Chỉ ánh xạ P2002 theo unique cụ thể. Đọc nhiều bảng cần ảnh nhất quán dùng RepeatableRead hoặc một truy vấn.
- `services/classes.js` quản lý thông tin lớp, lịch và DTO. `services/schedule.js` export `overlaps(a,b)` cho hai lớp có startsOn, endsOn, slots. `services/enrollments.js` quản lý đăng ký. `services/attendance.js` quản lý buổi. `services/gradeMath.js` export `calculate(components,scores)` và `summarize(rows)` dùng số nguyên đã quy đổi hoặc Prisma.Decimal. `services/grades.js` quản lý nháp và trả `readGradebook(tx,actor,classId)`. `services/publications.js` công bố và đọc kết quả cá nhân. `services/notifications.js` lưu thông báo sau commit. Báo cáo, dashboard và Excel dùng chung phép tính, cùng DTO và phạm vi.
- Routes export router mặc định CommonJS. Tách schema khi cần. Mọi params, query, body qua `parse` với Zod 4 strict, PATCH chỉ cập nhật khóa xuất hiện, kiểm ít nhất một trường, không default. Thông điệp tiếng Việt. Không log token, mật khẩu, điểm hay lỗi DB thô ra client.
- Frontend giữ main.jsx và providers. `lib/api.js` giữ default Axios, `get`, `errMsg`, thêm Bearer và xử lý 401 đúng phiên. `lib/query.js` giữ queryClient và export `clearPrivateData()` hủy query rồi clear toàn cache. `auth/AuthProvider.jsx` export `AuthProvider`, `useAuth()` trả `{user,loading,login,register,replaceSession,logout,refresh}`. Token trong sessionStorage, khởi động bằng GET /me, không lưu mật khẩu. Hủy cây UI cũ, bỏ token/cache và state cục bộ khi đổi phiên, chặn phản hồi muộn của phiên cũ. Khi logout lỗi mạng báo chưa xác nhận thu hồi và cho thử lại. Bảo vệ URL theo role, hiển thị từ chối có đường về. Không dựa vào UI để bảo mật.
- `App.jsx` quản lý route, `components/AppShell.jsx` nhận `children`, dùng useAuth, NavLink, thông báo và theme. Các page export default, lấy `classId` từ useParams. `ClassPage.jsx` dùng `?tab=overview|students|attendance|grades|stats` và `?tab=overview|attendance|results` theo vai trò. Panel export default nhận `{classId}`. `ClassCard` nhận `{item,onEnroll,onWithdraw,busy}`. `Dashboard` nhận `{role}`. `NotificationBell` không cần props. Chỉ nối page đã tồn tại từng đợt. Không dựng dữ liệu giả.
- Query key bắt đầu bằng `[user.id,resource,...filters]`, resource gồm me, classes, class, roster, attendance, grades, results, stats, dashboard, timetable, notifications, users. Dùng hook Query và mutation, vô hiệu hóa tất cả tài nguyên liên quan sau ghi. Đăng ký ảnh hưởng lịch, lớp, roster, dashboard, kết quả. Công bố ảnh hưởng grades, results, notifications, dashboard. Làm mới khi mở tab và khi xung đột. Chuông truy vấn mỗi 30 giây khi đang đăng nhập và khi focus. Không retry mutation tự động. Hiển thị errMsg và trạng thái cục bộ riêng.

## Ma trận quyền

| Tài nguyên | STUDENT | TEACHER | ADMIN |
|---|---|---|---|
| Hồ sơ, phiên, thông báo | Chính mình | Chính mình | Chính mình |
| Tài khoản hệ thống | Không | Không | Danh sách, tạo GV/Admin, đổi vai trò, khóa/mở |
| Thông tin lớp | Danh mục và lớp đang học | Tạo và chỉ đọc/đổi mở lớp phụ trách | Xem tất cả và phân công |
| Đăng ký, danh sách | Ghi/rút chính mình, không xem bạn học | Xem active và bảo lưu của lớp mình | Không xem danh sách cá nhân |
| Buổi, điểm danh | Lịch sử của mình khi active | Quản lý lớp mình, chỉ ghi người active | Không |
| Điểm, xuất, công bố | Bản công bố của mình khi active | Nháp, thống kê, xuất và công bố lớp mình | Chỉ tổng hợp tiến độ công bố |
| Lịch, dashboard | Lịch active và tổng quan riêng | Lịch và tổng hợp lớp phụ trách | Tổng hợp hệ thống |

Không trả hash, token phiên khác, ID nội bộ phiên, dữ liệu điểm của người khác hay danh sách học viên cho sinh viên. Quản trị không mặc nhiên có quyền giảng viên. Sai vai trò hoặc lớp ngoài phạm vi trả 403, ID không tồn tại trả 404 sau kiểm vai trò. Truy vấn thông báo người khác trả 404.

## Chuyển trạng thái và cạnh tranh

1. Đăng ký tài khoản luôn STUDENT, chờ quản trị duyệt. Mỗi người chỉ có một phiên chưa thu hồi. Khi chuyển phiên, kiểm vé có audience riêng và phiên đích trong giao dịch giữ khóa người dùng. Băm bcryptjs cost 12, JWT ký bằng JWT_SECRET có hạn 8 giờ cùng Session. Logout thu hồi sid. Đổi mật khẩu, khóa hoặc đổi role thu hồi mọi phiên trong transaction. Kiểm mật khẩu hiện tại trước khi đổi và đối chiếu hash còn khớp trong transaction. Không tự đổi quyền/khóa. Khóa không xóa lịch sử.
2. Lớp mới đóng. Mở/đóng là đặt giá trị đích idempotent. Phân công khóa lớp rồi kiểm lại giảng viên đúng vai trò, không khóa. Mọi ghi học vụ khóa lớp và kiểm lại người phụ trách nên không thể dùng quyền cũ sau chuyển giao.
3. Đăng ký khóa sinh viên rồi lớp. Kiểm theo thứ tự mở, chưa active, còn chỗ, không trùng lịch với mọi lớp active khác. Hai lịch trùng nếu có cùng thứ, giao thời gian nửa mở và có ít nhất một ngày thứ đó trong phần giao hai khoảng ngày đóng. Đếm active trực tiếp, không duy trì counter. Tạo hoặc kích hoạt đúng Enrollment cũ. Rút khóa tương tự, đòi mở và active, đặt withdrawnAt. Mỗi thay đổi thành viên tăng gradeVersion của lớp để tránh công bố tập sinh viên cũ. Không xóa điểm danh, điểm hoặc snapshot.
4. Buổi duy nhất theo lớp/ngày. Lô điểm danh khóa lớp và so version buổi, đối chiếu tất cả enrollment cùng lớp active, upsert theo khóa kép rồi tăng version một lần. Không thay ô vắng mặt trong payload.
5. Cấu hình và lô điểm so gradeVersion sau khóa. Cấu hình thay thế đầy đủ, cập nhật theo ID, tạo ID mới, chặn xóa thành phần có điểm. Trọng số đúng 10000 đơn vị phần trăm nhỏ nhất. Ghi điểm theo khóa kép, null xóa ô, không coi 0 là thiếu. Tăng gradeVersion một lần khi dữ liệu đổi. Mọi lô hợp lệ toàn bộ mới commit. Đọc tổng kết tính từ bảng hiện tại, không lưu tổng nháp dư thừa.
6. Công bố khóa lớp, kiểm role, version, cấu hình, active và thay đổi. Tạo Publication duy nhất theo lớp/version, PublicationResult bất biến cho từng active gồm chi tiết, tên, trọng số, giá trị, tổng, kết quả. Cập nhật publishedVersion và publishedAt trong cùng transaction. Gửi lặp cùng version đã công bố trả chính Publication ấy và không nhân đôi thông báo. Phiên bản cũ khác hiện hành trả STALE_VERSION. Sinh viên đọc snapshot gần nhất của Enrollment, không join sang nháp. Sau commit tạo Notification theo PublicationResult với unique và skipDuplicates. Nếu ghi thông báo lỗi, bản công bố vẫn thành công, dùng kết quả chưa có thông báo làm hàng đợi bền vững, thử bù khi đọc thông báo và khi gửi lại. Không gửi thông báo trước commit.
7. Điểm tổng kết = tổng(score × weight)/100, làm tròn half-up một chữ số rồi so với 5,0. Thiếu cấu hình hoặc thiếu ô trả null. Trung bình là trung bình tổng kết đã làm tròn, tỷ lệ đạt = đạt/đủ điểm × 100, cả hai làm tròn một chữ số, mẫu rỗng trả null. Dashboard giảng viên tính trên lượt học active của lớp được lọc, không lấy trung bình các tỷ lệ lớp. Phổ 11 nhóm [0,1) đến [9,10) và đúng 10. Chuyên cần chỉ đếm bản ghi đã ghi của active. Export tạo sau khi đọc dữ liệu nhất quán, chuỗi dùng inlineStr XML escape, không tạo công thức từ dữ liệu người dùng.

## Thời gian, demo và kiểm thử

Instant lưu UTC, hiển thị Asia/Ho_Chi_Minh. Ngày học thuần dùng DATE và chuỗi YYYY-MM-DD, ca lưu phút trong ngày địa phương. Tuần bắt đầu thứ hai. Không dùng timezone máy chủ để dịch ngày. Seed gọi trực tiếp `node prisma/seed.js` từ backend, đọc mật khẩu demo từ môi trường runtime, không thêm npm script. Dữ liệu có namespace riêng.

Dùng node:test, strict assert, Ctx.start(t) và request qua HTTP. Trước mọi ghi test, xác minh DATABASE_URL là schema webkit_test riêng, fixture dùng mã ngẫu nhiên, dọn theo ID đúng thứ tự FK trong t.after/finally. Playwright dùng server thật theo cấu hình sẵn, môi trường test kế thừa từ tiến trình cha, tạo fixture qua helper backend chỉ trong Node test runner, không mở endpoint test. Kiểm tra 375/768/1280, hai theme, Tab, Enter, Escape, focus, reload, gửi kép, mất API, giảm chuyển động, console và tràn trang. Không reset DB.

## Truy vết

| SPEC | API chính dưới /api | Kiểm thử backend | Playwright |
|---|---|---|---|
| R01 | POST auth/register, login, logout, GET/PATCH me, PUT me/password | auth.test.js | smoke.spec.js |
| R02 | GET/POST admin/users, PATCH admin/users/:id, PUT admin/classes/:id/teacher | admin.test.js | admin.spec.js |
| R03–04 | GET/POST classes, GET classes/:id, PUT registration, POST/DELETE enrollment, GET students | classes.test.js, enrollment.test.js | smoke.spec.js |
| R05 | GET/POST sessions, GET/PUT attendance, GET my-attendance | attendance.test.js | attendance.spec.js |
| R06–07 | GET grades, PUT components/scores, POST publications, GET results, GET notifications, PUT read | grades.test.js, publication.test.js | grades.spec.js |
| R08 | GET stats, grades.xlsx | reports.test.js | grades.spec.js |
| R09–11 | GET timetable, dashboard, classes, notifications | dashboard.test.js | dashboard.spec.js, smoke.spec.js |
| R12 | seed local, pas d’API publique | seed.test.js | Données isolées des tests |

Les deux dernières expressions de la ligne R12 signifient qu’aucune API de seed n’est exposée et que les données de test sont isolées.
