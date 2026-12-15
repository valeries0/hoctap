# Đề xuất 3 Concept UX/UI cho hệ thống hoctap

Tài liệu này tổng hợp 3 hướng thiết kế (A/B/C) cho website **Quản lý lớp học phần và kết quả học tập**, đáp ứng đầy đủ 3 vai trò (**Sinh viên**, **Giảng viên**, **Quản trị viên**), ưu tiên trải nghiệm **Desktop (1280 px)** cho Giảng viên/Quản trị viên và **Mobile (375 px)** cho Sinh viên, hỗ trợ **Light/Dark mode** và toàn bộ tính năng mở rộng (Dashboard biểu đồ, xuất Excel, thời khóa biểu lịch tuần, kiểm tra trùng lịch khi đăng ký, thông báo điểm mới, trang quản trị).

---

## 1. Ba Concept A / B / C

### Concept A: Học Đường Tối Giản (Classroom Clean)
- **Cảm hứng & Triết lý:** Lấy cảm hứng từ **Google Classroom** kết hợp thanh tab nhất quán của **Canvas**. Tối giản tối đa nhiễu thị giác, tổ chức mọi thao tác xoay quanh thẻ lớp học phần rõ ràng, dễ hiểu ngay lần đầu sử dụng.
- **Màu sắc (Light / Dark):**
  - *Light:* Nền trang `#F8FAFC`, bề mặt thẻ `#FFFFFF`, chữ chính `#0F172A`, màu nhấn Xanh Lam Học Thuật `#2563EB`, trạng thái Đạt `#15803D`, Chưa đạt/Lỗi `#DC2626`, Cảnh báo `#D97706`.
  - *Dark:* Nền trang `#0F172A`, bề mặt thẻ `#1E293B`, chữ chính `#F8FAFC`, màu nhấn `#60A5FA` (đảm bảo độ tương phản WCAG AA).
- **Bố cục chính:**
  - *1280 px:* Topbar mảnh (logo, tìm kiếm nhanh, chuông thông báo, nút chuyển Sáng/Tối, menu hồ sơ) + Sidebar trái thu gọn được (240 px). Vào chi tiết lớp dùng thanh tab ngang cố định (`Tổng quan`, `Sinh viên`, `Điểm danh`, `Bảng điểm`, `Thống kê`).
  - *375 px:* Topbar gọn (tiêu đề trang, chuông thông báo, nút Sáng/Tối) + **Bottom Tab Bar** 4 mục cố định (`Trang chủ`, `Tìm lớp`, `Lịch học`, `Hồ sơ`).
- **Tương tác nổi bật:** Thẻ lớp hiển thị dải màu phân biệt học kỳ, sĩ số dạng thanh tiến độ (`32/40`), nhãn trạng thái mở/đóng đăng ký rõ ràng; các thao tác chính nằm ngay đầu trang.

### Concept B: Không Gian Học Vụ Chuyên Sâu (Canvas Academic Workspace)
- **Cảm hứng & Triết lý:** Lấy cảm hứng từ **Canvas LMS** kết hợp bố cục bảng dữ liệu chuyên dụng cho nghiệp vụ giảng dạy và đào tạo. Ưu tiên tốc độ thao tác mật độ cao cho giảng viên (nhập điểm nhanh như bảng tính, chuyển lớp tức thì không mất ngữ cảnh).
- **Màu sắc (Light / Dark):**
  - *Light:* Nền giấy dịu `#FAFAF9`, bề mặt `#FFFFFF`, viền sắc nét `#E7E5E4`, chữ chính `#1C1917`, màu nhấn Xanh Ngọc Bích `#0F766E`, nhấn phụ Hổ Phách `#B45309` cho bản nháp chưa công bố.
  - *Dark:* Nền `#111315`, bề mặt `#1A1D21`, viền `#2E3338`, chữ chính `#F3F4F6`, màu nhấn `#2DD4BF`.
- **Bố cục chính:**
  - *1280 px:* **Hai lớp điều hướng** — Thanh Rail hẹp cố định bên trái (64 px: Tổng quan, Lớp học, Lịch tuần, Quản trị) + Sub-sidebar theo ngữ cảnh (220 px: danh sách lớp đang dạy hoặc mục con của lớp). Trang chủ có cột phải cố định hiển thị *Thông báo điểm mới & Việc cần xử lý* (lớp còn thiếu điểm, lớp chưa công bố).
  - *375 px:* Drawer trượt cho điều hướng chính + Bộ chọn nhanh lớp học (Class Switcher) ghim trên đầu màn hình, bảng điểm chuyển thành danh sách thẻ mở rộng theo sinh viên.
- **Tương tác nổi bật:** Bảng điểm hỗ trợ di chuyển ô bằng phím mũi tên/Enter, thanh trạng thái ghim dưới đáy báo số thay đổi chưa lưu và trạng thái *"Đã sửa sau công bố — cần công bố lại"*.

### Concept C: Trung Tâm Dữ Liệu Học Tập (Analytics-First Hub)
- **Cảm hứng & Triết lý:** Phong cách SaaS hiện đại (tập trung trực quan hóa). Đưa biểu đồ thống kê, lịch tuần tương tác và cảnh báo học vụ lên làm trung tâm ngay khi mở ứng dụng, tạo ấn tượng mạnh về mặt dữ liệu.
- **Màu sắc (Light / Dark):**
  - *Light:* Nền `#FFFFFF`, vùng phụ `#F4F4F5`, chữ chính `#09090B`, màu nhấn Chàm (Indigo) `#4F46E5`, Xanh lục `#059669` cho tỷ lệ đạt.
  - *Dark:* Nền `#09090B`, thẻ `#18181B`, viền `#27272A`, chữ chính `#FAFAFA`, màu nhấn `#818CF8`.
- **Bố cục chính:**
  - *1280 px:* Topbar tích hợp thanh điều hướng ngang + hộp tìm kiếm nhanh (`Ctrl+K`) + bộ lọc học kỳ toàn cục. Trang chủ dạng lưới **Bento Dashboard** (KPI tổng quan, biểu đồ phân bố điểm/tỷ lệ đạt, lịch tuần rút gọn, danh sách lớp gần đây).
  - *375 px:* Các khối KPI xếp thành dải vuốt ngang (horizontal scroll snap), bên dưới là danh sách lớp và lịch học theo ngày dạng thẻ dọc.
- **Tương tác nổi bật:** Biểu đồ tương tác lọc nhanh danh sách sinh viên (bấm vào nhóm *"Thiếu điểm"* hoặc *"Chưa đạt"* để lọc ngay bảng bên dưới); panel trượt bên phải (Slide-over) để xem nhanh hồ sơ/lịch sử điểm danh mà không rời trang.

---

## 2. Sitemap toàn hệ thống

### A. Khu vực Công khai & Xác thực
- `/dang-nhap` — Đăng nhập (email/mã số, mật khẩu, thông báo lỗi rõ nguyên nhân).
- `/dang-ky` — Đăng ký tài khoản mới (tự động cấp vai trò **Sinh viên**).

### B. Khu vực Dùng chung (sau khi đăng nhập)
- `/ho-so` — Quản lý thông tin cá nhân, đổi mật khẩu.
- `/thong-bao` — Danh sách thông báo (điểm mới công bố, điểm cập nhật sau công bố lại), đánh dấu đã đọc.
- Điều khiển toàn cục: Chuyển đổi **Light / Dark mode**, nút **Đăng xuất** (thu hồi phiên phía máy chủ, xóa dữ liệu cache phiên cũ).

### C. Phân hệ Sinh viên
- `/` — Tổng quan sinh viên (lớp đang học, lịch học hôm nay, thông báo điểm mới, tóm tắt số buổi vắng).
- `/tim-lop` — Tra cứu & đăng ký lớp học phần (tìm theo mã lớp, tên học phần, học kỳ; cảnh báo trùng lịch học; nút Đăng ký / Rút đăng ký).
- `/thoi-khoa-bieu` — Thời khóa biểu dạng lịch tuần (hiển thị theo thứ/ca học, lọc theo học kỳ).
- `/lop-cua-toi` — Danh sách các lớp đang theo học.
- `/lop-cua-toi/:classId` — Chi tiết lớp học phần của sinh viên:
  - Tab *Thông tin lớp & Lịch học* (kèm nút Rút đăng ký khi lớp còn mở).
  - Tab *Điểm danh* (tổng số buổi Có mặt / Vắng / Có phép và chi tiết từng buổi).
  - Tab *Kết quả học tập* (chỉ hiển thị bản điểm đã công bố: trọng số, điểm thành phần hoặc `Chưa có điểm`, điểm tổng kết làm tròn 1 chữ số thập phân, kết quả `Đạt` / `Chưa đạt` theo ngưỡng 5,0).

### D. Phân hệ Giảng viên
- `/` — Dashboard giảng viên (KPI sĩ số, số SV thiếu điểm, điểm TB, tỷ lệ đạt + biểu đồ phân bố điểm & chuyên cần + danh sách lớp phụ trách).
- `/giang-day/lop` — Quản lý lớp học phần (tạo lớp mới, mở/đóng đăng ký, tìm kiếm/lọc theo mã, tên, học kỳ).
- `/giang-day/lop/:classId` — Không gian chi tiết lớp học phần:
  - Tab *Tổng quan & Thống kê* (sĩ số thực tế/tối đa, số SV còn thiếu điểm, điểm TB lớp, tỷ lệ đạt trên nhóm đã có tổng kết, biểu đồ phổ điểm).
  - Tab *Sinh viên* (danh sách sinh viên đã đăng ký, trạng thái bảo lưu nếu rút/đăng ký lại).
  - Tab *Điểm danh* (tạo buổi học theo ngày, ghi/sửa `Có mặt` / `Vắng` / `Có phép` cho từng SV).
  - Tab *Bảng điểm* (khai báo thành phần & trọng số tổng = 100%, nhập/sửa điểm 0–10, tính tổng kết tự động khi đủ thành phần, nút **Công bố điểm** / **Công bố lại**, nút **Xuất Excel**).
- `/thoi-khoa-bieu` — Lịch giảng dạy dạng lịch tuần.

### E. Phân hệ Quản trị viên (Admin)
- `/quan-tri` — Dashboard tổng quan hệ thống (biểu đồ người dùng, lớp mở/đóng, tiến độ công bố điểm).
- `/quan-tri/tai-khoan` — Quản lý tài khoản (tạo tài khoản Giảng viên/Admin, đổi vai trò, khóa/mở khóa).
- `/quan-tri/lop-hoc-phan` — Quản lý toàn bộ lớp học phần và **phân công giảng viên** phụ trách lớp.

---

## 3. Các luồng P0 (Ưu tiên Demo & Kiểm thử E2E)

### P0.1: Xác thực, phân quyền & Quản trị phân công
1. Sinh viên tự đăng ký tại `/dang-ky` → chờ quản trị viên duyệt, sau đó đăng nhập với quyền Sinh viên.
2. Admin đăng nhập → vào `/quan-tri/tai-khoan` tạo/cấp quyền Giảng viên, hoặc vào `/quan-tri/lop-hoc-phan` phân công giảng viên phụ trách lớp.
3. Kiểm tra bảo vệ quyền: Sinh viên truy cập URL hoặc API giảng viên/admin bị từ chối (403) và hiển thị thông báo rõ nguyên nhân. Đăng xuất thu hồi phiên, tải lại trang buộc đăng nhập lại.

### P0.2: Mở lớp → Tìm & Đăng ký (chặn trùng lịch & hết chỗ) → Rút & Đăng ký lại
1. Giảng viên tạo lớp mới (mã lớp, tên học phần, học kỳ, năm học, lịch học, sĩ số tối đa) và bật trạng thái **Mở đăng ký**.
2. Sinh viên vào `/tim-lop`, tìm theo mã/tên/học kỳ → hệ thống đối chiếu lịch học hiện tại, hiển thị cảnh báo ngay nếu trùng lịch và chặn đăng ký khi API trả lỗi trùng lịch, trùng lớp hoặc hết chỗ (kể cả tranh chấp chỗ cuối).
3. Sinh viên đăng ký thành công → sĩ số tăng đúng thực tế, lớp xuất hiện trong `/lop-cua-toi` và `/thoi-khoa-bieu`. Giảng viên tải lại trang thấy tên sinh viên và sĩ số mới.
4. Sinh viên rút đăng ký khi lớp còn mở (lịch sử điểm/điểm danh được bảo lưu) → khi đăng ký lại, hệ thống khôi phục nguyên vẹn điểm và điểm danh trước đó.

### P0.3: Điểm danh theo buổi & Tra cứu chuyên cần
1. Giảng viên vào Tab *Điểm danh*, tạo buổi học theo ngày và chọn trạng thái `Có mặt`, `Vắng`, `Có phép` cho từng sinh viên.
2. Giảng viên sửa trạng thái của 1 sinh viên trong 1 buổi cụ thể → hệ thống cập nhật chính xác bản ghi đó, không ảnh hưởng buổi khác.
3. Sinh viên mở `/lop-cua-toi/:classId` (Tab *Điểm danh*) thấy đúng số buổi vắng và lịch sử từng buổi.

### P0.4: Trọng số 100%, Nhập điểm, Công bố / Công bố lại, Thông báo, Thống kê & Xuất Excel
1. Giảng viên khai báo thành phần điểm; biểu mẫu kiểm tra trực tiếp tổng trọng số phải bằng `100%` (hiển thị lệch bao nhiêu % nếu chưa đủ/vượt).
2. Giảng viên nhập điểm `0–10` (chặn giá trị ngoài khoảng); ô trống hiển thị `Chưa có điểm`. Hệ thống chỉ tính điểm tổng kết khi đủ mọi thành phần, làm tròn 1 chữ số thập phân, xét `Đạt` từ `5,0`.
3. Giảng viên bấm **Công bố điểm** → Sinh viên nhận thông báo trên biểu tượng chuông, xem được điểm chi tiết, tổng kết và kết quả `Đạt`/`Chưa đạt`.
4. Giảng viên sửa điểm sau khi đã công bố → giao diện gắn nhãn *"Bản nháp mới chưa công bố"*, phía sinh viên vẫn chỉ thấy phiên bản cũ cho tới khi giảng viên bấm **Công bố lại**.
5. Giảng viên xem Tab *Thống kê* (sĩ số, số SV thiếu điểm, điểm TB lớp, tỷ lệ đạt chỉ tính trên nhóm đã có tổng kết, biểu đồ phổ điểm) và bấm **Xuất Excel** tải file `.xlsx`.

### P0.5: Thời khóa biểu lịch tuần & Light/Dark mode
1. Sinh viên và Giảng viên mở `/thoi-khoa-bieu` xem lịch theo tuần (Thứ 2–Chủ nhật, khung giờ/ca học), chuyển đổi học kỳ/tuần.
2. Nút chuyển Sáng/Tối áp dụng tức thì, lưu tùy chọn và giữ nguyên tương phản chuẩn trên biểu đồ, bảng dữ liệu và thẻ lớp.

---

## 4. Thiết kế bố cục màn hình 375 px và 1280 px

### Màn hình 375 px (Mobile — Ưu tiên Sinh viên)
- **Hệ lưới:** 1 cột, lề ngang `16 px`, khoảng cách khối `12–16 px`, vùng chạm tối thiểu `44×44 px` cho mọi nút và tab.
- **Cấu trúc mẫu (Tìm & Đăng ký lớp / Chi tiết lớp Sinh viên):**
```text
+-----------------------------------+
| [Logo]  Tìm lớp      [Chuông][S/T]|
+-----------------------------------+
| [Ô tìm kiếm mã/tên lớp...]        |
| [Học kỳ v] [Tất cả trạng thái v]  |
+-----------------------------------+
| +-------------------------------+ |
| | INT3306 • Lập trình Web       | |
| | HK1 2026-2027 • T3 (7h-9h30)  | |
| | Sĩ số: 38/40 • [Đang mở]      | |
| | [!] Trùng lịch với INT2204    | |
| | [ Đăng ký lớp (Disabled) ]    | |
| +-------------------------------+ |
| +-------------------------------+ |
| | INT3401 • Cơ sở dữ liệu       | |
| | HK1 2026-2027 • T5 (9h30-12h) | |
| | Sĩ số: 25/40 • [Đang mở]      | |
| | [     Đăng ký lớp học     ]   | |
| +-------------------------------+ |
+-----------------------------------+
| [Trang chủ][Tìm lớp][Lịch][Hồ sơ] |
+-----------------------------------+
```
- **Thời khóa biểu trên 375 px:** Thanh chọn ngày ngang (T2–CN) ở trên cùng, bên dưới liệt kê các ca học trong ngày dạng thẻ dọc (kèm nút chuyển sang chế độ xem toàn tuần cuộn ngang khi cần).
- **Bảng điểm & Điểm danh Sinh viên trên 375 px:** Hiển thị thẻ tóm tắt nổi bật (Điểm tổng kết, nhãn `Đạt`/`Chưa đạt`, số buổi vắng) phía trên; bên dưới là danh sách từng thành phần điểm (tên, trọng số %, điểm hoặc `Chưa có điểm`) không cần cuộn ngang.

### Màn hình 1280 px (Desktop — Ưu tiên Giảng viên & Quản trị viên)
- **Hệ lưới:** 12 cột trong vùng nội dung chính (tối đa `1280–1440 px`), lề `24 px`, khoảng cách `20–24 px`.
- **Cấu trúc mẫu (Chi tiết lớp Giảng viên — Tab Bảng điểm & Thống kê):**
```text
+--------+--------------------------------------------------------+
| Sidebar| [Lớp INT3306 - Lập trình Web]  [Mở ĐK: Bật] [Chuông][S/T]
| 240px  +--------------------------------------------------------+
|        | [Tổng quan] [Sinh viên] [Điểm danh] [Bảng điểm*] [TK]  |
| Tổng   +--------------------------------------------------------+
| quan   | KPI: Sĩ số 38/40 | Thiếu điểm: 3 | TB: 7.4 | Đạt: 91%  |
|        +--------------------------------------------------------+
| Lớp    | [Cấu hình trọng số (100%)] [Xuất Excel] [Công bố điểm] |
| dạy    | Banner: Có 2 điểm mới sửa chưa công bố lại             |
|        +--------------------------------------------------------+
| Lịch   | MSSV   | Họ tên    | CC(10%) | GK(30%)| CK(60%)| TK |KQ|
| tuần   |--------|-----------|---------|--------|--------|----|--|
|        | SV001  | Nguyễn A  | [ 9.0 ] | [ 7.5 ]| [ 8.0 ]| 8.0|Đ |
| Hồ sơ  | SV002  | Trần B    | [ 8.0 ] | [Chưa ]| [Chưa ]| -- |--|
+--------+--------------------------------------------------------+
```
- **Dashboard biểu đồ (1280 px):** Hàng trên gồm 4 thẻ KPI; hàng giữa chia 2 cột (`7/5`) đặt biểu đồ cột phân bố điểm (0–10) và biểu đồ tròn/thanh tỷ lệ Đạt – Chưa đạt – Thiếu điểm; hàng dưới là bảng lớp học phần cần xử lý.
- **Trang Quản trị (1280 px):** Bảng quản lý tài khoản và phân công giảng viên có bộ lọc vai trò, tìm kiếm tức thì và modal/panel gán giảng viên rõ ràng.

### Quy chuẩn chung về Biểu mẫu, Bàn phím, Lỗi và Giảm chuyển động
- **Kiểm tra biểu mẫu & Lỗi API:** Validate trực tiếp ở client (định dạng email, mật khẩu, trọng số = 100%, điểm 0–10) và luôn hiển thị nguyên nhân chi tiết trả về từ máy chủ (ví dụ: *"Lớp đã đủ sĩ số 40/40"*, *"Trùng lịch học thứ 3 tiết 1–3 với lớp INT2204"*) dưới dạng cảnh báo dễ đọc (`role="alert"`).
- **Hỗ trợ bàn phím:** Thứ tự `Tab` hợp lý, vòng sáng `focus-visible` rõ nét ở cả Light/Dark mode; trong bảng điểm và điểm danh hỗ trợ `Enter` để lưu nhanh và `Escape` để đóng hộp thoại/hủy sửa.
- **Giảm chuyển động:** Tôn trọng `prefers-reduced-motion: reduce` (tắt hiệu ứng trượt, hoạt ảnh biểu đồ và chuyển cảnh màu nền).

---

## 5. So sánh ưu, nhược điểm giữa 3 Concept

| Tiêu chí | Concept A (Classroom Clean) | Concept B (Canvas Workspace) | Concept C (Analytics-First Hub) |
|---|---|---|---|
| **Giảng viên trên Desktop (1280 px)** | Gọn, dễ dùng, tab lớp rõ ràng; chuyển qua lại nhiều lớp cần quay về sidebar. | **Tốt nhất** cho nhập điểm/điểm danh dày đặc và chuyển nhanh giữa nhiều lớp. | Mạnh về theo dõi số liệu & lọc nhanh từ biểu đồ; nhập liệu ít không gian dọc hơn. |
| **Sinh viên trên Mobile (375 px)** | **Tốt nhất**: Bottom Tab Bar quen thuộc, thẻ lớp thoáng, thao tác một tay cực nhanh. | Tốt, nhưng cấu trúc 2 tầng điều hướng phải giản lược thành Drawer trên mobile. | Khá tốt, song các khối KPI vuốt ngang dễ làm màn hình trang chủ hơi dài. |
| **Khả năng mở rộng & Quản trị** | Dễ mở rộng thêm module qua sidebar mà không phá bố cục. | Rất hợp khi hệ thống mở rộng thêm nhiều học kỳ và nghiệp vụ đào tạo. | Dễ mở rộng widget dashboard, nhưng cần kiểm soát để tránh rối thông tin. |
| **Ấn tượng khi Demo** | Sạch sẽ, hiện đại, tập trung đúng luồng nghiệp vụ chính. | Chuyên nghiệp, đúng chất phần mềm quản lý đào tạo thực tế. | **Nổi bật nhất** về mặt thị giác nhờ biểu đồ và Bento Dashboard ngay trang chủ. |
| **Độ phức tạp triển khai** | **Thấp – Trung bình** (dễ hoàn thiện chỉn chu, ít lỗi responsive). | Trung bình – Cao (nhiều trạng thái điều hướng 2 lớp). | Trung bình – Cao (nhiều thành phần dashboard và đồng bộ bộ lọc). |

---

## 6. Đề xuất lựa chọn

**Đề xuất: Chọn Concept A (Học Đường Tối Giản)** — đồng thời kế thừa 2 điểm mạnh thực dụng từ Concept B và C:
1. **Từ Concept B:** Thanh trạng thái bản nháp/đã công bố trong bảng điểm và hỗ trợ nhập điểm nhanh bằng bàn phím cho giảng viên trên 1280 px.
2. **Từ Concept C:** Khối 4 KPI + biểu đồ phân bố điểm/tỷ lệ đạt ngay trên Dashboard giảng viên và trang quản trị.

**Lý do đề xuất Concept A:**
- Cân bằng tốt nhất giữa hai mục tiêu trái ngược của đề bài: **nhẹ, nhanh, thao tác một tay trên Mobile 375 px** cho Sinh viên (nhờ Bottom Tab Bar và thẻ lớp tối giản) và **rộng rãi, rõ ràng trên Desktop 1280 px** cho Giảng viên/Admin (nhờ Sidebar thu gọn + thanh tab nhất quán theo lớp).
- Bám sát tham khảo UX Google Classroom & Canvas, dễ đạt độ hoàn thiện cao về Light/Dark mode, bàn phím, kiểm thử Playwright E2E và trình diễn trọn vẹn mọi luồng P0 mà không bị rối giao diện.

## 7. Quyết định đã chốt trong chat — A+ (mã pipeline A)

Dùng bố cục, điều hướng và thẻ lớp của A. Bắt buộc kết hợp bảng điểm và điểm danh thao tác nhanh bằng bàn phím của B, hiển thị thay đổi chưa lưu và trạng thái chờ công bố lại. Dùng dashboard của C với bốn chỉ số, biểu đồ tương tác và bộ lọc theo học kỳ cho giảng viên và quản trị viên, giới hạn theo quyền. Hỗ trợ sáng/tối toàn hệ thống. Ưu tiên sinh viên trên điện thoại, giảng viên và quản trị viên trên desktop. Giữ đủ yêu cầu trong DE_BAI, TRA_LOI và diễn giải phương án ở CAU_HOI.
