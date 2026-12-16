# Tiến độ

Concept A+ (mã A), kết hợp bảng điểm của B và dashboard của C.

- [x] T01 · codex · Tạo schema Prisma đầy đủ và migration PostgreSQL đầu tiên theo DATABASE, bao gồm enum, khóa kép chống ghép sai lớp, CHECK và index.
- [x] T02 · gemini · Thiết lập nền giao diện A+, token sáng/tối, typography, Button, form và phản hồi dùng chung, thay tiêu đề mẫu.
- [x] T03 · codex · Xây dựng khóa transaction, xác thực Bearer JWT, kiểm phiên và ma trận quyền theo vai trò và bản ghi.
- [x] T04 · codex · Thực hiện R01 trong service tài khoản, bcryptjs, cấp JWT và Session, tự đăng ký STUDENT, đọc/sửa hồ sơ, đổi mật khẩu và thu hồi phiên.
- [x] T05 · codex · Viết schema Zod dùng chung cho tài khoản và route R01 qua parse, asyncHandler và service auth.
- [x] T06 · codex · Thực hiện quy tắc lịch lặp, lớp học phần, phạm vi danh mục, mở/đóng và danh sách sinh viên R03.
- [x] T07 · codex · Cài đặt đăng ký, rút và khôi phục R04 an toàn khi tranh chấp.
- [x] T08 · deepseek · Khai báo Zod và router lớp, tìm kiếm, danh sách, mở/đóng và đăng ký/rút R03–R04.
- [x] T09 · codex · Thực hiện quản trị R02, đổi quyền, khóa/mở, cấp tài khoản và phân công giảng viên có kiểm tra ràng buộc.
- [x] T10 · deepseek · Viết router quản trị R02 với Zod và schema tài khoản dùng chung.
- [x] T11 · codex · Tích hợp đợt đầu R01–R04 vào Express bằng registry tường minh, giữ health, Swagger và middleware lỗi.
- [x] T12 · deepseek · Cập nhật OpenAPI đợt đầu cho tài khoản, quản trị, lớp, đăng ký và health.
- [x] T13 · deepseek · Xây dựng fixture kiểm thử dùng chung cho HTTP và Playwright với Ctx và Prisma test riêng.
- [x] T14 · deepseek · Thay kiểm thử backend mẫu bằng kiểm thử sản phẩm R01–R02 và giữ hồi quy health/404.
- [x] T15 · deepseek · Kiểm thử HTTP R03–R04, tập trung cạnh tranh và lịch học.
- [x] T16 · codex · Thiết lập phiên frontend, Axios Bearer, AuthProvider và cô lập cache theo người dùng.
- [x] T17 · gemini · Thiết kế AppShell A+ responsive và thẻ lớp có điều kiện đăng ký.
- [x] T18 · deepseek · Làm form đăng nhập, đăng ký sinh viên, hồ sơ và đổi mật khẩu theo mẫu A+.
- [x] T19 · gemini · Kết nối danh mục, lớp của tôi, lớp giảng dạy và form tạo lớp với API R03–R04.
- [x] T20 · gemini · Dựng chi tiết lớp đợt đầu, tab thông tin và danh sách sinh viên, mở/đóng đăng ký.
- [x] T21 · gemini · Làm trang admin quản lý tài khoản và phân công lớp bằng form, bảng và dialog theo A+.
- [x] T22 · gemini · Thay App kiểm tra kết nối bằng Router sản phẩm đợt đầu R01–R04 và guard theo phiên, vai trò.
- [x] T23 · gemini · Thay smoke Playwright mẫu bằng luồng dọc R01–R04 và kiểm tra quản trị thật.
- [x] T24 · gemini · Thực hiện R05 service buổi học, điểm danh theo lô và lịch sử cá nhân.
- [x] T25 · deepseek · Viết router Zod và tài liệu OpenAPI module điểm danh R05.
- [x] T26 · gemini · Thiết kế và kết nối panel điểm danh hai vai trò, thao tác nhanh và quản lý thay đổi chưa lưu.
- [x] T27 · gemini · Xây dựng phép tính chính xác và service bảng điểm nháp R06.
- [x] T28 · gemini · Thực hiện công bố bất biến, đọc kết quả riêng và thông báo sau commit R07.
- [x] T29 · deepseek · Viết router Zod và OpenAPI cho cấu hình, điểm, công bố, kết quả và thông báo.
- [x] T30 · gemini · Thiết kế bảng điểm giảng viên A+ kết nối R06–R08, nhập nhanh và phản hồi trạng thái.
- [x] T31 · gemini · Làm form cấu hình trọng số và gắn vào bảng điểm.
- [x] T32 · gemini · Kết nối kết quả sinh viên, chuông và trang thông báo R07.
- [x] T33 · gemini · Xây dựng báo cáo lớp và xuất tệp Excel OOXML thật bằng dependency sẵn có.
- [x] T34 · gemini · Xây dựng lịch tuần và dashboard có giới hạn dữ liệu cho ba vai trò R09–R10.
- [x] T35 · deepseek · Viết router và OpenAPI cho báo cáo, Excel, lịch và dashboard.
- [x] T36 · codex · Hoàn tất registry API và Swagger đợt hai R05–R10.
- [x] T37 · gemini · Dựng dashboard tương tác A+ và tab thống kê lớp với bốn KPI, biểu đồ và danh sách lọc được.
- [x] T38 · gemini · Dựng lịch tuần desktop và lịch theo ngày mobile có tương tác R09.
- [x] T39 · gemini · Kết nối trang chủ sinh viên và hoàn thành route, tab, chuông và điều hướng sản phẩm.
- [x] T40 · deepseek · Viết kiểm thử HTTP chuyên cần R05.
- [x] T41 · gemini · Kiểm thử bảng điểm, snapshot và thông báo R06–R07.
- [x] T42 · gemini · Kiểm thử thống kê, Excel, lịch và dashboard R08–R10.
- [x] T43 · gemini · Bổ sung Playwright cho điểm danh và bảng điểm xuyên hai vai trò.
- [x] T44 · gemini · Bổ sung Playwright lịch, dashboard, theme và hồi quy khả năng truy cập R09–R11.
- [x] T45 · gemini · Tạo seed demo phong phú, chạy lại an toàn theo R12.
- [x] T46 · codex · Kiểm tra seed idempotent và tính nhất quán dữ liệu demo.
- [x] T47 · deepseek · Thay README mẫu bằng hướng dẫn cài đặt, chạy, kiểm thử và demo hoctap.

## Kiểm tra
- Đạt · backend · npm exec --offline -- prisma validate
- Đạt · backend · npm exec --offline -- prisma migrate deploy
- Đạt · backend · npm exec --offline -- prisma generate
- Đạt · backend · npm test
- Đạt · frontend · npm run build
- Đạt · frontend · npm run e2e

## Kiểm chứng ngày 15/12/2026

- Đã tích hợp 47/47 task. GPT điều phối. Web Kit ghi tác giả và reviewer thực tế trong TASKS.json. Reviewer lead là GPT trong chat khi CLI lỗi hoặc khi cần đối chiếu bằng thực nghiệm. Đợt cuối dùng bản điều phối tạm riêng cho dự án để tránh tự động chuyển mọi việc sang Codex.
- PostgreSQL 16, schema webkit_test. Prisma validate, migrate deploy, generate và 45/45 bài kiểm tra backend đạt.
- Build Vite thành công. Playwright Chromium đạt 39/39 ở 375, 768, 1280 px. Ảnh từng ca ở frontend/test-results, không đưa lên Git.
- Đã mở bản build bằng Chromium và đăng nhập thử ba vai trò trên schema public tại máy phát triển. Seed tạo 9 tài khoản, 6 lớp, 41 điểm và 18 thông báo. Đã xác minh chạy lại seed không thêm bản ghi trong schema thử riêng.
- Kiểm tra npm audit còn 4 cảnh báo cao và 2 trung bình phía backend trong nhóm phụ thuộc Prisma và nodemon. Frontend không còn cảnh báo. Cần đánh giá nâng cấp tương thích trước khi đưa lên production.
- Hướng dẫn chạy và demo trong README.md. Chưa triển khai lên máy chủ công khai.

## Cập nhật bố cục ngày 15/12/2026

- Khung trang phủ chiều ngang màn hình, sidebar bám trái, lưới bốn cột co giãn, khoảng cách thẻ 8–10 px và bo góc thẻ 8 px. Thông báo chia hai cột trên màn hình rộng.
- Sửa tràn 4 px của thanh tab lớp ở 768 px. Đã kiểm tra Trang chủ và Thông báo ở 375, 768, 1024, 1280 và 1733 px. Bổ sung kiểm tra vị trí sidebar, hồ sơ và các cột ở 1733 px trong dashboard.spec.js.
- Build Vite thành công, backend đạt 45/45, Playwright đạt 39/39. Không còn lỗi bố cục đã biết trong các ca trên.

## Hồ sơ, QR, phổ điểm và dữ liệu demo ngày 15/12/2026

- Đã áp dụng hai migration bổ sung trên webkit_test và public. Hồ sơ có 24 trường tùy chọn trong 6 nhóm, định danh được che khi xem. Dùng dữ liệu giả lập.
- Điểm danh bằng mã hiệu lực 5 phút, có cấp lại và đóng, kiểm tra sinh viên thuộc lớp. Máy chiếu cập nhật sĩ số mỗi 3 giây. Đã kiểm tra ảnh QR, đăng nhập từ liên kết và luồng camera giả lập. Chưa thử camera điện thoại thật. Để dùng trên nhiều thiết bị, phục vụ ứng dụng qua địa chỉ HTTPS chung.
- Phổ điểm gộp thành 6 cột tương tác. Đã xác minh trên public có 72 sinh viên, 8 giảng viên, 1 quản trị viên, 24 lớp, 45 ca lặp, 450 lượt đăng ký, 189 buổi, 4.353 bản ghi điểm danh và 1.081 điểm.
- Prisma validate, generate và deploy đạt. Backend 48/48, kiểm thử nhóm điểm 2/2, Vite build và Playwright 45/45 đạt. Chạy lại riêng hồ sơ và QR 6/6 đạt sau khi bổ sung camera giả lập. Đã xem các ảnh demo của DEMO_SV7 và DEMO_GV1. Mã trong ảnh đã đóng.

## Tổ chức đào tạo, lớp hành chính và phản hồi

- Đã nâng cấp schema webkit_test và public bằng migration 20261215010300_organization_feedback. Seed bổ sung 3 khoa, 4 ngành, 5 bộ môn và 3 lớp hành chính. Mỗi lớp có đúng 24 sinh viên và cố vấn cùng khoa. Không còn sinh viên chưa có ngành hoặc giảng viên chưa có khoa trong dữ liệu demo. DEMO_GV1 thuộc CNTT giảng dạy DEMO_CS102 của khoa khác.
- Bổ sung phân công quản trị, chọn ngành/khoa khi cấp tài khoản, đơn vị chính thức trong hồ sơ, danh sách lớp hành chính theo quyền và hộp thư phản hồi có tệp, trả lời và chuông thông báo. Hướng dẫn demo ở luồng 4 và 5 của README.
- Prisma validate, generate, migrate deploy, 54/54 bài backend, 2/2 bài nhóm điểm, build Vite và 51/51 bài Playwright đạt. Sửa ca kiểm thử tổng tài khoản khi các worker khác tạo hoặc dọn dữ liệu cùng lúc. Đã kiểm tra trên tài khoản demo cả ba vai trò ở 375, 768, 1280 và 1733 px.
- Còn 4 cảnh báo cao và 2 trung bình từ npm audit phía backend, trong nhóm Prisma và nodemon như lần trước. Cần xử lý trước khi triển khai công khai.

### 15/12/2026 — Học liệu, thông báo và tài khoản

- Đã áp dụng ba migration cho webkit_test và public, giữ phân công cũ, thêm ba tệp thư viện vào dữ liệu demo. Hỗ trợ nhiều bộ môn khác khoa, nhận phản hồi theo phân công. Hướng dẫn ở README luồng 6 và 7.
- Cố vấn đăng tin kèm tệp dưới 10 MB. Giảng viên chia sẻ học liệu dưới 50 MB hoặc liên kết và lời nhắn. Kiểm quyền tải theo thành viên hiện tại. Chuông thông báo trong ứng dụng cập nhật định kỳ.
- Sinh viên tự đăng ký chờ duyệt. Mỗi tài khoản chỉ giữ một phiên. Neon rà soát xung đột đăng nhập, DeepSeek hỗ trợ SQL và mã tải tệp, GPT điều phối và tích hợp.
- Sửa bài thử dùng phiên cũ sau khi chuyển phiên, chờ menu di động tải xong và giới hạn ô tìm kiếm trong trang quản trị. Bổ sung kiểm thử đăng nhập đồng thời sau khi phiên cũ hết hạn. Giữ khóa người nhận hệ thống khi tạo phản hồi để tránh lỗi nếu tài khoản được dọn đồng thời.
- Prisma validate và migrate status đạt, 346 tham chiếu OpenAPI hợp lệ. Đạt 58/58 backend, 2/2 frontend, Vite build, 57/57 Playwright tại 375, 768 và 1280 px. Chạy lại 12/12 ca đăng nhập và luồng chính sau khi cập nhật vé chuyển phiên. Kiểm tra riêng giới hạn tệp 50 MiB và đối chiếu SHA-256 tệp tải về.

### 15/12/2026 — Thư viện, chờ duyệt, hẹn giờ điểm, lịch và tìm kiếm

- Đã triển khai 5 thay đổi. DeepSeek FPT hỗ trợ mã giao diện, tìm kiếm, dữ liệu và kiểm thử. Gemini Neon điều phối khi quota Codex 5 giờ còn 4%, rà soát lịch công bố, viết kiểm thử máy chủ và tài liệu API. GPT tiếp tục tích hợp khi quota đặt lại.
- Đã áp dụng migration 20261216000400_release cho webkit_test và public, xác minh trigger PostgreSQL. Hẹn giờ dùng múi giờ Việt Nam. Hủy lịch nếu đổi bản nháp, danh sách đăng ký, người phụ trách, khóa tài khoản giảng viên hay công bố thủ công. Đã bổ sung 5 tài liệu vào 3 mẫu cũ, giữ nguyên tài liệu người dùng.
- Đạt 59/59 backend, 2/2 frontend, build Vite và 63/63 Playwright. Sau khi bổ sung kiểm thử giao diện hẹn giờ, đổi, hủy, đã chạy lại 27/27 bài liên quan ở 375, 768, 1280 px. Kiểm tra 353 tham chiếu OpenAPI, thử tìm không dấu ở thư viện và chọn lịch bằng tài khoản demo sinh viên, kiểm tra màu bìa ở 1560 px. Đã khởi động lại web và kiểm tra /api/health/db.
- Tuần 1 dựa vào thời gian mở các lớp trong phạm vi từng người dùng. Phân loại thư viện suy ra từ tiêu đề. Chưa có lịch tuần chuẩn riêng toàn trường.

### 15/12/2026 — Tín chỉ, tài chính, tiến trình và hỗ trợ tài khoản

- GPT điều phối và tích hợp. DeepSeek FPT viết bản đầu của bộ lọc, tiến trình và tài chính. Gemini Neon hỗ trợ đặt lại mật khẩu, rà soát và sửa giao diện tài chính.
- Áp dụng migration 20261216000500_reset và 20261216000600_finance trên webkit_test và public. 24 lớp cũ có 2–4 tín chỉ. Đơn giá ban đầu 800.000 đồng, tổng tín chỉ ngành ban đầu 130. Không reset dữ liệu. Xem quy tắc giá, rút lớp và giả lập tại README.
- Đã tích hợp bộ lọc lớp trên navbar, tiến trình, PDF, tóm tắt cho cố vấn và liên kết một lần trong 15 phút. Đã kiểm tra phiếu tiếng Việt 50 môn, 362 tham chiếu OpenAPI, Prisma, 63/63 bài backend và 2/2 bài frontend.
- Build Vite thành công. Playwright toàn bộ đạt 77/78, sau khi đồng bộ đóng bộ lọc với điều hướng đã chạy lại riêng bài còn lỗi 12/12 lần thành công ở 375, 768 và 1280 px. Web đã khởi động lại. Chưa tích hợp thu tiền thật hay chữ ký số.

### 15/12/2026 — Mở rộng dữ liệu vận hành mẫu

- Neon tạo danh mục đào tạo, DeepSeek FPT hỗ trợ danh sách tên, địa phương, điểm và chuyên cần. GPT rà soát, chỉnh logic và tích hợp vào seed. Bổ sung 512 tài khoản, 276 lớp học phần, 16 lớp hành chính và 1.079 giao dịch mẫu. Tổng cộng 593 tài khoản demo, có thêm 2 tài khoản ngoài bộ mẫu trên DB hiện tại. Kiểm tra 593 hồ sơ có ngày sinh và số điện thoại. Chạy seed lần hai không phát sinh thêm tài khoản hay lớp.
- Backend 63/63, chạy lại seed.test.js 3/3 sau khi thêm kiểm tra danh sách quản trị và công nợ. Build Vite đạt. Playwright kiểm tra trực tiếp tiến trình và tài chính ba khóa, tìm lớp, lớp cố vấn và lớp dạy của GV9. Giữ nguyên phiên admin đang hoạt động và kiểm tra API quản trị trên DB test riêng. Web và DB phản hồi bình thường.

### 16/12/2026 — Lịch thi học kỳ

- Neon viết giao diện lịch thi. DeepSeek FPT hỗ trợ biểu mẫu, lịch mẫu và kiểm thử. GPT tích hợp, sửa xử lý UUID, múi giờ, cách chia ngày và kiểm tra quyền theo lớp.
- Áp dụng migration 20261216000700_exams trên public và webkit_test. 343 lịch thi cho 300 lớp, 6 học kỳ và đủ 4 hình thức thi. Không trùng giờ sinh viên trong dữ liệu mẫu. Cùng lớp dùng chung điểm tổng kết và KQHT hiện hành, thanh toán xét toàn kỳ.
- 65/65 kiểm thử backend, build Vite, 15/15 Playwright cho lịch thi, bộ lọc và các luồng cơ bản. Chạy lại 5/5 bài kiểm thử lịch thi và seed sau khi giãn ngày thi mẫu. Kiểm tra trực tiếp DEMO_SV73 và DEMO_GV9, xác nhận web và DB đang hoạt động.

### 16/12/2026 — Chỉ hiển thị kết quả sau ngày thi

- Kiểm tra 343 đợt thi. Sáu đợt chưa diễn ra có 106 lượt điểm tổng kết công bố trước. API và giao diện Lịch thi chỉ hiện điểm và KQHT cho từng đợt đã qua ngày theo giờ Việt Nam. Giữ điểm gốc và công nợ.
- 65/65 kiểm thử backend, build thành công, 6/6 Playwright lịch thi. Kiểm tra trực tiếp qua tài khoản mẫu xác nhận cả 6 đợt đều trả score và passed bằng null. Đã khởi động lại web.
