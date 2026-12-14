# Tiến độ

Concept A

- [x] T01 · codex · Tạo schema Prisma đầy đủ và migration PostgreSQL đầu tiên theo DATABASE, bao gồm enum, khóa kép chống ghép sai lớp, CHECK và index.
- [ ] T02 · gemini · Thiết lập nền giao diện A+, token sáng/tối, typography, Button, form và phản hồi dùng chung, thay tiêu đề mẫu.
- [x] T03 · codex · Xây dựng khóa transaction, xác thực Bearer JWT, kiểm phiên và ma trận quyền theo vai trò và bản ghi.
- [x] T04 · codex · Thực hiện R01 trong service tài khoản, bcryptjs, cấp JWT và Session, tự đăng ký STUDENT, đọc/sửa hồ sơ, đổi mật khẩu và thu hồi phiên.
- [x] T05 · codex · Viết schema Zod dùng chung cho tài khoản và route R01 qua parse, asyncHandler và service auth.
- [x] T06 · codex · Thực hiện quy tắc lịch lặp, lớp học phần, phạm vi danh mục, mở/đóng và danh sách sinh viên R03.
- [x] T07 · codex · Cài đặt đăng ký, rút và khôi phục R04 an toàn khi tranh chấp.
- [x] T08 · deepseek · Khai báo Zod và router lớp, tìm kiếm, danh sách, mở/đóng và đăng ký/rút R03–R04.
- [x] T09 · codex · Thực hiện quản trị R02, đổi quyền, khóa/mở, cấp tài khoản và phân công giảng viên có kiểm tra ràng buộc.
- [ ] T10 · deepseek · Viết router quản trị R02 với Zod và schema tài khoản dùng chung.
- [ ] T11 · codex · Tích hợp đợt đầu R01–R04 vào Express bằng registry tường minh, giữ health, Swagger và middleware lỗi.
- [ ] T12 · deepseek · Cập nhật OpenAPI đợt đầu cho tài khoản, quản trị, lớp, đăng ký và health.
- [ ] T13 · deepseek · Xây dựng fixture kiểm thử dùng chung cho HTTP và Playwright với Ctx và Prisma test riêng.
- [ ] T14 · deepseek · Thay kiểm thử backend mẫu bằng kiểm thử sản phẩm R01–R02 và giữ hồi quy health/404.
- [ ] T15 · deepseek · Kiểm thử HTTP R03–R04, tập trung cạnh tranh và lịch học.
- [x] T16 · codex · Thiết lập phiên frontend, Axios Bearer, AuthProvider và cô lập cache theo người dùng.
- [ ] T17 · gemini · Thiết kế AppShell A+ responsive và thẻ lớp có điều kiện đăng ký.
- [ ] T18 · deepseek · Làm form đăng nhập, đăng ký sinh viên, hồ sơ và đổi mật khẩu theo mẫu A+.
- [ ] T19 · deepseek · Kết nối danh mục, lớp của tôi, lớp giảng dạy và form tạo lớp với API R03–R04.
- [ ] T20 · deepseek · Dựng chi tiết lớp đợt đầu, tab thông tin và danh sách sinh viên, mở/đóng đăng ký.
- [ ] T21 · deepseek · Làm trang admin quản lý tài khoản và phân công lớp bằng form, bảng và dialog theo A+.
- [ ] T22 · codex · Thay App kiểm tra kết nối bằng Router sản phẩm đợt đầu R01–R04 và guard theo phiên, vai trò.
- [ ] T23 · deepseek · Thay smoke Playwright mẫu bằng luồng dọc R01–R04 và kiểm tra quản trị thật.
- [ ] T24 · codex · Thực hiện R05 service buổi học, điểm danh theo lô và lịch sử cá nhân.
- [ ] T25 · deepseek · Viết router Zod và tài liệu OpenAPI module điểm danh R05.
- [ ] T26 · gemini · Thiết kế và kết nối panel điểm danh hai vai trò, thao tác nhanh và quản lý thay đổi chưa lưu.
- [ ] T27 · codex · Xây dựng phép tính chính xác và service bảng điểm nháp R06.
- [ ] T28 · codex · Thực hiện công bố bất biến, đọc kết quả riêng và thông báo sau commit R07.
- [ ] T29 · deepseek · Viết router Zod và OpenAPI cho cấu hình, điểm, công bố, kết quả và thông báo.
- [ ] T30 · gemini · Thiết kế bảng điểm giảng viên A+ kết nối R06–R08, nhập nhanh và phản hồi trạng thái.
- [ ] T31 · deepseek · Làm form cấu hình trọng số và gắn vào bảng điểm.
- [ ] T32 · deepseek · Kết nối kết quả sinh viên, chuông và trang thông báo R07.
- [ ] T33 · codex · Xây dựng báo cáo lớp và xuất tệp Excel OOXML thật bằng dependency sẵn có.
- [ ] T34 · codex · Xây dựng lịch tuần và dashboard có giới hạn dữ liệu cho ba vai trò R09–R10.
- [ ] T35 · deepseek · Viết router và OpenAPI cho báo cáo, Excel, lịch và dashboard.
- [ ] T36 · codex · Hoàn tất registry API và Swagger đợt hai R05–R10.
- [ ] T37 · gemini · Dựng dashboard tương tác A+ và tab thống kê lớp với bốn KPI, biểu đồ và danh sách lọc được.
- [ ] T38 · gemini · Dựng lịch tuần desktop và lịch theo ngày mobile có tương tác R09.
- [ ] T39 · deepseek · Kết nối trang chủ sinh viên và hoàn thành route, tab, chuông và điều hướng sản phẩm.
- [ ] T40 · deepseek · Viết kiểm thử HTTP chuyên cần R05.
- [ ] T41 · deepseek · Kiểm thử bảng điểm, snapshot và thông báo R06–R07.
- [ ] T42 · deepseek · Kiểm thử thống kê, Excel, lịch và dashboard R08–R10.
- [ ] T43 · deepseek · Bổ sung Playwright cho điểm danh và bảng điểm xuyên hai vai trò.
- [ ] T44 · deepseek · Bổ sung Playwright lịch, dashboard, theme và hồi quy khả năng truy cập R09–R11.
- [ ] T45 · deepseek · Tạo seed demo phong phú, chạy lại an toàn theo R12.
- [ ] T46 · deepseek · Kiểm tra seed idempotent và tính nhất quán dữ liệu demo.
- [ ] T47 · deepseek · Thay README mẫu bằng hướng dẫn cài đặt, chạy, kiểm thử và demo hoctap.

## Kiểm tra
Chưa chạy.
