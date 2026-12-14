# Quy trình làm web với AI

Mỗi khối trích dẫn là một prompt có thể gửi nguyên văn. Bắt đầu từ bước 1 khi mới nhận đề. Khi quay lại dự án, dùng prompt cuối trang. Mọi đường dẫn dưới đây tính từ thư mục dự án mới.

## 1. Chốt bài toán trước khi code

> Đọc AGENTS.md và docs/DE_BAI.md. Đóng vai người phân tích sản phẩm và thiết kế UX. Tóm tắt yêu cầu bắt buộc, chỉ hỏi phần chưa rõ trong một lượt tối đa 6 câu theo danh sách dưới. Đợi tôi trả lời. Sau đó điền docs/SPEC.md, đánh dấu giả định và điều ngoài phạm vi. Đề xuất 3 concept A/B/C khác nhau về cách hoàn thành tác vụ. Mỗi concept mô tả bố cục màn đầu từ trên xuống, phong cách, điểm nhấn, hành động chính, cách dùng trên mobile và đánh đổi. Khuyến nghị một phương án kèm lý do. Dừng cho tôi chọn, chưa sửa code.

1. Ai gặp vấn đề gì và kết quả nào chứng minh web hữu ích?
2. Những ai sử dụng, mỗi người được xem và sửa dữ liệu của ai?
3. Ba tác vụ quan trọng nhất là gì, tác vụ nào phải demo đầu tiên?
4. Quy tắc nào tuyệt đối phải đúng, kể cả khi hai người thao tác cùng lúc?
5. Người dùng chủ yếu dùng thiết bị nào, thích hoặc muốn tránh phong cách nào?
6. Đề bắt buộc chức năng, tích hợp, dữ liệu, hạn nộp hay tiêu chí chấm nào?

**Đạt khi** mỗi yêu cầu bắt buộc có mã, vai trò, màn hình, luồng chính, nhánh lỗi và tiêu chí quan sát được. P0 là phần phải chạy khi demo. P1 có thể làm sau. Không cắt yêu cầu bắt buộc để giảm phạm vi.

## 2. Chọn giao diện và lập kế hoạch

> Tôi chọn concept B [thay B nếu cần]. Cập nhật docs/SPEC.md và docs/DESIGN_SYSTEM.md. Mô tả màn hình quan trọng nhất ở 375 và 1280 px, từ điều hướng đến hành động cuối. Chốt màu HEX, cặp chữ/nền dễ đọc, font hỗ trợ tiếng Việt, thang chữ, khoảng cách, bo góc, bóng, icon, trạng thái bàn phím, loading, rỗng, lỗi và thành công. Ánh xạ token vào frontend/src/styles/index.css. Chia docs/TIEN_DO.md thành các luồng dọc theo thứ tự phụ thuộc. Mỗi luồng gắn một yêu cầu và một bài demo. Chưa làm toàn bộ trang bằng dữ liệu giả.

Nếu dùng Open Design, gửi kèm SPEC và prompt này trước khi triển khai.

> Vẽ cùng một tác vụ P0 với cùng bộ dữ liệu tiếng Việt theo 3 concept trong SPEC, ở mobile và desktop. Cho thấy cả trường hợp không thể thực hiện tác vụ và cách khắc phục. Không thêm tính năng mới. Xuất ảnh để so sánh.

**Đạt khi** người dùng biết bước kế tiếp ngay trên màn đầu. Chọn bố cục phù hợp công việc. Trang quản trị có thể vào thẳng danh sách và bộ lọc. Chỉ thêm landing, FAQ, header hoặc footer khi phục vụ luồng đã chốt.

## 3. Thiết kế dữ liệu và API

> Đọc SPEC và điền docs/KIEN_TRUC.md cho P0. Chốt model, quan hệ, khóa, index, dữ liệu riêng tư, ma trận quyền, trạng thái và điều kiện chuyển. Với từng thao tác, ghi HTTP method, path, đầu vào, JSON trả về, mã lỗi, ai có quyền và màn hình gọi. Nêu cách xử lý gửi lại, thao tác đồng thời và thời gian nếu liên quan. Lập bảng truy vết từ mã yêu cầu đến endpoint và test. Phân biệt phần đã có trong repo với phần cần viết. Chỉ ra mâu thuẫn cần giải quyết trước khi tạo migration.

**Đạt khi** có thể dự đoán kết quả của từng request hợp lệ, sai dữ liệu, thiếu quyền và xung đột. Nếu đề không cần tài khoản, ghi rõ chức năng công khai. Chỉ dùng khóa giao dịch khi quy tắc thực sự cần.

## 4. Làm từng luồng từ DB tới giao diện

> Thực hiện luồng P0 đầu tiên chưa xong trong docs/TIEN_DO.md. Đọc AGENTS.md, SPEC, DESIGN_SYSTEM và KIEN_TRUC. Tạo schema Prisma, migration có tên rõ nghĩa và seed chạy lại được nếu cần. Viết test API bằng Ctx, service xử lý quy tắc, kiểm quyền, Zod, route và OpenAPI. Dựng UI bằng component chung, Router, Axios và TanStack Query với API thật. Xử lý tải, rỗng, lỗi, gửi lặp, thành công và cập nhật cache. Dùng nội dung tiếng Việt đúng ngữ cảnh. Thay màn kiểm tra kết nối và test của nó bằng luồng sản phẩm ngay khi có trang thật. Chạy test, build, ghi kết quả và lệnh tái hiện vào TIEN_DO. Không đánh dấu xong nếu còn dùng mock cho tác vụ chính.

**Đạt khi** thao tác từ trình duyệt thay đổi đúng dữ liệu, tải lại vẫn đúng, gọi API trực tiếp với sai quyền bị chặn. Lặp bước 4–5 cho từng luồng. Dùng bản ghi demo tự tạo, không bịa đánh giá khách hàng hay số liệu thật.

## 5. Kiểm tra và sửa lỗi

> Dùng Playwright MCP nếu có, hoặc viết và chạy Playwright Test trong frontend/e2e. Với từng P0, đi qua luồng thành công, dữ liệu sai, sai quyền và một tình huống biên trong SPEC. Kiểm tra tại 375, 768 và 1280 px, cả hai theme nếu hỗ trợ. Thử Tab, Enter, Escape, focus, nhấn liên tiếp, tải lại, mất API và khôi phục. Xem console và request lỗi, kiểm tra tràn ngang, chữ bị cắt, nút bị che. Lưu ảnh trước/sau sửa vào test-results, che dữ liệu cá nhân. Với mỗi lỗi ghi bước tái hiện, mong đợi, thực tế. Sửa nguyên nhân, thêm test hồi quy, chạy lại. Báo rõ phần chưa kiểm tra.

**Đạt khi** test backend, build frontend, E2E và kiểm tra thủ công luồng chính đều có kết quả. Khi dùng MCP thì mở hai server dev. Khi chạy npm run e2e thì tắt hai server dev để Playwright tự chạy chúng.

## 6. Hoàn thiện và bàn giao

> Đối chiếu từng yêu cầu bắt buộc với code và bằng chứng test. Rà lại thứ bậc chữ, khoảng cách, tương phản, tính nhất quán của form, bảng, hộp thoại và phản hồi thao tác. Không đổi nghiệp vụ khi chỉnh thẩm mỹ. Thử cài sạch trên DB riêng, chạy migration, seed, test, build và demo theo từng vai trò. Cập nhật README, biến môi trường mẫu, Swagger, KIEN_TRUC và TIEN_DO. Ghi rõ hạn chế còn lại. Không đưa bí mật hoặc dữ liệu cá nhân vào tài liệu.

**Đạt khi** người khác có thể chạy dự án theo README trên máy mới và tự kiểm tra từng P0. Nếu cần triển khai, lập thêm kế hoạch hosting, HTTPS, cấu hình production, backup và rollback theo môi trường đích.

## Tiếp tục ở phiên AI mới

> Đọc AGENTS.md, docs/DE_BAI.md và docs/TIEN_DO.md, sau đó đọc tài liệu liên quan và đối chiếu code. Tóm tắt phần chạy được, phần chưa kiểm chứng và bước tiếp theo. Tiếp tục việc ưu tiên cao nhất chưa xong theo QUY_TRINH.md. Giữ quyết định đã chốt. Cập nhật tiến độ khi kết thúc.
