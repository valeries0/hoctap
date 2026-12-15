# Hệ thống giao diện A+ — Học Đường Tối Giản

## Nguyên tắc

Một lớp là đơn vị điều hướng chính. Đặt việc có thể làm ngay cạnh trạng thái quyết định thao tác đó. Dùng thẻ thoáng cho sinh viên, bảng có tiêu đề cố định cho giảng viên, biểu đồ có thể lọc dữ liệu cho giảng viên và admin. Nội dung tiếng Việt, số thập phân hiển thị theo vi-VN, ngày dd/mm/yyyy, giờ 24 giờ. Giá trị gửi API dùng định dạng hợp đồng.

## Token trong `frontend/src/styles/index.css`

Khai báo Tailwind 4 `@theme` cho sáng, ghi đè biến dưới `:root[data-theme='dark']`. Đồng bộ `color-scheme`, ưu tiên lựa chọn đã lưu trong localStorage `hoctap-theme`, nếu chưa chọn dùng `prefers-color-scheme`. Áp dụng trước khi vẽ lần đầu. Không lưu dữ liệu học tập cùng tùy chọn.

| Token `--color-` | Sáng | Tối | Sử dụng |
|---|---|---|---|
| canvas | #F8FAFC | #0F172A | Nền trang |
| raised | #FFFFFF | #1E293B | Thẻ, bảng, dialog |
| fg | #0F172A | #F8FAFC | Chữ chính trên canvas/raised |
| fg-2 | #475569 | #CBD5E1 | Chú thích trên canvas/raised |
| line | #E2E8F0 | #334155 | Đường phân cách trang trí |
| line-2 | #64748B | #94A3B8 | Biên điều khiển cần nhận biết |
| hover | #EFF6FF | #273952 | Nền hover với chữ fg |
| brand | #2563EB | #60A5FA | Liên kết, focus, nền CTA |
| brand-fg | #FFFFFF | #0F172A | Chữ trên brand |
| inv / inv-fg | #0F172A / #FFFFFF | #F8FAFC / #0F172A | Hành động tương phản |
| success | #15803D | #86EFAC | Đạt, đang mở |
| danger | #DC2626 | #FCA5A5 | Lỗi, chưa đạt |
| warning | #D97706 | #FBBF24 | Icon và dải cảnh báo |
| warning-fg | #92400E | #FDE68A | Chữ cảnh báo trên raised |

Mục tiêu WCAG AA 4,5:1 cho chữ thường, 3:1 cho chữ lớn, viền điều khiển và focus. Dùng chữ fg hoặc warning-fg khi màu nhấn không đủ tương phản. Nhãn và icon luôn đi kèm màu. Kiểm tra cả nền hover và disabled. Thay `text-white` cố định của Button brand bằng `text-brand-fg`.

## Chữ và kích thước

Inter Variable có sẵn, nạp bộ ký tự tiếng Việt, dự phòng system-ui, sans-serif. H1 30/38, mobile 24/32, H2 24/32, H3 20/28, H4 16/24, tiêu đề 600–700. Body 16/24, bảng 14/20, caption 13/18. Dùng tabular-nums cho sĩ số, giờ và điểm. Thang khoảng cách 4, 8, 10, 12, 16, 20, 24, 32, 48 px. Bo input 5 px, nút 6 px, thẻ 8 px, dialog 10 px. Bóng thẻ `0 2px 8px #0F172A0A`, dialog `0 16px 48px #02061733`. Lucide 18–22 px, nét 1,75–2. Nút chỉ có icon có tên truy cập. Vùng chạm tối thiểu 44×44 px.

## Bố cục

### 375 px

Một cột, lề 16 px, khoảng cách giữa các thẻ 8–10 px. Topbar gọn gồm tên trang, chuông có số chưa đọc và nút sáng/tối. Thanh đáy cố định chừa safe area, nội dung có padding đáy. Sinh viên dùng Trang chủ, Tìm lớp, Lịch học, Hồ sơ. Giảng viên dùng Trang chủ, Lớp dạy, Lịch dạy, Hồ sơ. Admin dùng Tổng quan, Tài khoản, Phân công, Hồ sơ. Lớp của tôi có liên kết từ trang chủ. Không che nút lưu khi bàn phím ảo mở.

Tìm lớp đi từ ô mã/tên, bộ lọc học kỳ và trạng thái, số kết quả tới thẻ lớp. Thẻ có dải màu ổn định theo học kỳ, mã, tên, năm, giảng viên, ca và khoảng ngày, thanh sĩ số có số `38/40`, nhãn mở/đóng. Hiện lý do như `Trùng lịch với INT2204, Thứ 3 07:00–09:30` ngay trên nút. Nếu đã học, ưu tiên xem lớp và rút khi mở. Rút cần xác nhận bảo lưu lịch sử. Sau đăng ký đổi thẻ, cập nhật lịch và cho mở lớp.

Chi tiết sinh viên có tab Thông tin, Điểm danh, Kết quả. Đầu tab có tổng vắng hoặc điểm tổng kết và kết quả, bên dưới là danh sách từng buổi hoặc từng thành phần có trọng số. Chưa công bố dùng trạng thái riêng. Lịch có thanh chọn T2–CN, thẻ ca theo giờ, tùy chọn xem cả tuần cuộn cục bộ. Bảng giảng viên thu thành từng sinh viên có thể mở rộng, giữ nút lưu và trạng thái bản nháp. Dashboard xếp KPI hai cột, biểu đồ một cột. Quản trị dùng thẻ và dialog vừa màn hình.

### 768 px

Lề 16 px, hai cột thẻ, sidebar chuyển thành drawer có trả focus, topbar giữ tìm kiếm và hồ sơ. Tab trượt trong phạm vi thanh tab. Bảng cuộn nội bộ có tiêu đề và cột tên ghim, có nhãn vùng cuộn. Lịch tuần hiển thị lưới khi đủ rộng. Không cuộn ngang toàn trang.

### 1280 px

Topbar mảnh với thương hiệu hoctap, tìm kiếm theo phạm vi vai trò, chuông, sáng/tối và menu hồ sơ. Thanh trên cùng phủ hết chiều ngang, logo và menu hồ sơ cách biên 16 px. Sidebar 240 px bám biên trái khi cuộn, thu gọn có tooltip. Nội dung dùng hết chiều ngang còn lại với lề 16 px, lưới 4 cột và khoảng cách 8–10 px. Trang chủ sinh viên xếp thẻ lớp thẳng hàng với bốn KPI khi vùng lớp rộng từ 1240 px, hai thẻ từ 620 px và một thẻ khi hẹp hơn. Từ 1536 px, lịch hôm nay và chuyên cần mỗi khối chiếm một cột, thông báo chiếm hai cột. Trang lớp giảng viên có mã, tên, công tắc đăng ký, tab ghim Tổng quan, Sinh viên, Điểm danh, Bảng điểm, Thống kê. Hiện sĩ số và điều kiện thao tác trước bảng.

Bảng điểm có nút cấu hình, xuất Excel, công bố/công bố lại. Hiển thị tổng trọng số và phần thiếu/vượt trực tiếp. Bảng gồm mã số, họ tên, thành phần và %, tổng kết, kết quả. Thanh lưu ghim báo số ô chưa lưu, hủy và lưu. Phân biệt `Chưa công bố`, `Đã công bố`, `Bản nháp mới chưa công bố` với thay đổi cục bộ. Không công bố khi còn thay đổi cục bộ. Điểm danh chọn ngày/buổi trước bảng, mỗi hàng có nhóm ba trạng thái, cho thấy chưa ghi nhận. Cảnh báo trước khi bỏ thay đổi hoặc chuyển buổi.

Dashboard có lọc năm/học kỳ, bốn KPI, hai vùng biểu đồ mỗi vùng chiếm hai cột và danh sách liên quan. Giảng viên xem sĩ số, thiếu điểm, trung bình, tỷ lệ đạt, phổ điểm, kết quả và chuyên cần. Admin xem tài khoản, lớp, lớp mở, lớp từng công bố, biểu đồ vai trò, mở/đóng và tiến độ công bố. Nút cột/thanh có nhãn, giá trị, `aria-pressed`, Enter/Space lọc danh sách hoặc mở danh sách quản lý có bộ lọc. Có xóa lọc và bảng số liệu tương đương. Chỉ số tài khoản toàn hệ thống ghi rõ không phụ thuộc kỳ. Dùng CSS/SVG và HTML, không thêm thư viện biểu đồ.

## Phản hồi và khả năng truy cập

- Form có label thật, mô tả điều kiện, lỗi cạnh trường qua aria-describedby, focus trường lỗi đầu tiên. Lỗi API dùng `role='alert'`, thành công và trạng thái lưu dùng `aria-live='polite'`. Giữ dữ liệu nhập khi thất bại, chặn gửi kép, cho thử lại. Rỗng có hành động phù hợp. Loading có chữ, skeleton không thay đổi bố cục.
- Tab theo thứ tự đọc, có bỏ qua điều hướng, `:focus-visible` 3 px brand cách 3 px. Dùng Radix cho dialog, menu và tab. Escape đóng và trả focus. Không dùng liên kết disabled vẫn điều hướng.
- Bảng nhập nhanh dùng phím mũi tên chuyển ô khi không chỉnh văn bản, Enter xác nhận và lưu nhanh, Escape hủy ô đang sửa hoặc đóng dialog, Tab đi tiếp. Nhóm điểm danh hỗ trợ phím mũi tên, Space và Enter. Tên ô chứa sinh viên và thành phần hoặc buổi. Xung đột yêu cầu tải bản mới trước khi ghi đè.
- Chuyển trạng thái 120–180 ms. `prefers-reduced-motion: reduce` tắt animation, transition, scale, cuộn mượt và chuyển động biểu đồ. Kiểm tra cả hai theme tại 375, 768, 1280 px.
