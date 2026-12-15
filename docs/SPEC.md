# Đặc tả hoctap

## Mục tiêu và quyết định

Website full-stack quản lý lớp học phần và kết quả học tập. Sinh viên tự đăng ký, theo dõi lịch, chuyên cần và kết quả của mình. Giảng viên quản lý các lớp được giao. Quản trị viên quản lý tài khoản, phân công và theo dõi hệ thống.

Chọn **A+**, mã pipeline A theo mục 7 của CONCEPTS. Giữ điều hướng, thẻ lớp của A, nhập nhanh bằng bàn phím và trạng thái bản nháp của B, dashboard tương tác và bộ lọc học kỳ của C. Sáng/tối toàn hệ thống. Ưu tiên điện thoại cho sinh viên, desktop cho giảng viên và quản trị viên. Không có landing page.

## Sitemap

| URL | Vai trò | Nội dung và hành động |
|---|---|---|
| `/dang-nhap`, `/dang-ky` | Khách | Đăng nhập bằng email hoặc mã số, chọn ngành khi tự đăng ký sinh viên, chỉ đăng nhập sau khi được duyệt. Khi có phiên khác, chọn giữ phiên trước hoặc đăng nhập tại đây |
| `/` | Đã đăng nhập | Sinh viên xem lớp, lịch hôm nay, chuyên cần và thông báo. Giảng viên xem dashboard và lớp phụ trách. Admin chuyển tới `/quan-tri` |
| `/ho-so` | Cả ba | Xem mã số, vai trò, xem phân công đào tạo, sửa thông tin riêng, đổi mật khẩu, đăng xuất |
| `/thong-bao` | Cả ba | Danh sách riêng, đánh dấu đã đọc, mở kết quả, phản hồi, thông báo lớp hoặc học liệu nếu còn quyền |
| `/lop-hanh-chinh` | Cả ba | Xem lớp, khóa, ngành, khoa, cố vấn và danh sách sinh viên theo quyền |
| `/tai-lieu-hoc-tap` | Cả ba | Tìm, lọc và tải học liệu. Quản trị viên thêm tài liệu thư viện |
| `/phan-hoi` | Cả ba | Sinh viên và giảng viên gửi phiếu. Giảng viên và quản trị viên xử lý tại đơn vị được phân công |
| `/tim-lop` | Sinh viên | Tìm, lọc, kiểm tra điều kiện, đăng ký hoặc rút |
| `/diem-danh` | Sinh viên | Quét QR qua camera, ảnh trên thiết bị hoặc liên kết, xem buổi học và xác nhận |
| `/lop-cua-toi`, `/lop-cua-toi/:classId` | Sinh viên | Lớp đang học, thông tin và lịch, điểm danh, kết quả đã công bố |
| `/thoi-khoa-bieu` | Sinh viên, giảng viên | Học kỳ, tuần trước/sau, hôm nay, lịch theo ngày và tuần |
| `/giang-day/lop`, `/giang-day/lop/:classId` | Giảng viên | Tìm, tạo, mở/đóng lớp. Tổng quan, Sinh viên, Điểm danh, Bảng điểm, Thống kê |
| `/quan-tri` | Admin | Bốn chỉ số, biểu đồ tương tác, lọc học kỳ, liên kết quản lý |
| `/quan-tri/to-chuc` | Admin | Tạo khoa, ngành, bộ môn, lớp hành chính và phân công nhân sự, sinh viên, lớp học phần |
| `/quan-tri/tai-khoan` | Admin | Tìm, lọc, tạo tài khoản giảng viên/admin, đổi vai trò, khóa/mở |
| `/quan-tri/lop-hoc-phan` | Admin | Tìm tất cả lớp và phân công giảng viên |

## P0 và tiêu chí nghiệm thu

Tất cả các mục sau đều bắt buộc. Thứ tự demo nghiệp vụ là đăng ký và sĩ số → điểm danh → điểm và thống kê. Chuẩn bị tài khoản trước demo.

| Mã | Vai trò và thao tác | Kết quả quan sát được | Lỗi và phục hồi |
|---|---|---|---|
| R01 | Khách đăng ký, đăng nhập, người dùng tải lại, sửa hồ sơ, đổi mật khẩu, đăng xuất | Tự đăng ký chỉ nhận STUDENT, chờ quản trị viên duyệt mới có thể đăng nhập. Hồ sơ đúng người. Token cũ bị thu hồi sau đăng xuất hoặc đổi mật khẩu | Báo trường sai, email/mã trùng, sai thông tin hoặc bị khóa. Không hiện dữ liệu phiên trước |
| R02 | Admin tạo, tìm, đổi quyền, khóa/mở và phân công | Giảng viên tự phụ trách lớp mình tạo. Đổi phân công có hiệu lực ngay trên API. Phiên bị thu hồi khi đổi quyền hoặc khóa | Chặn tự khóa/hạ quyền, vai trò đang ràng buộc, phân công sai đối tượng. Hướng dẫn chuyển lớp hoặc xử lý đăng ký trước |
| R03 | Giảng viên tạo lớp đủ thông tin, mở/đóng, tìm theo mã, tên, học kỳ | Lớp mới đóng, đổi trạng thái và tải lại vẫn đúng. Chỉ giảng viên phụ trách chỉnh được | Báo mã trùng, lịch không hợp lệ, sĩ số không hợp lệ, sai quyền |
| R04 | Sinh viên tìm, đăng ký, rút và đăng ký lại | Sĩ số và danh sách khớp sau tải lại. Một chỗ cuối chỉ có một người thành công. Hai lớp trùng giờ chỉ đăng ký được một. Rút giữ nguyên lịch sử, đăng ký lại phục hồi | Hiển thị lớp trùng lịch, hết chỗ, đóng, đã đăng ký. Làm mới điều kiện sau xung đột. Chỉ rút khi còn mở |
| R05 | Giảng viên tạo buổi, ghi và sửa điểm danh. Sinh viên quét mã QR, xác nhận và xem lịch sử | Chỉ thay đổi đúng người và buổi. Đếm riêng Có mặt, Vắng, Có phép và hiển thị chưa ghi nhận | Chặn trùng ngày, người ngoài lớp, sai lớp, sửa đồng thời. Giữ thay đổi chưa lưu và cho tải lại |
| R06 | Giảng viên cấu hình trọng số, nhập và sửa điểm | Tổng đúng 100%, điểm 0–10, số 0 khác ô trống. Thiếu bất kỳ thành phần nào hiện Chưa có điểm và chưa xét đạt. Tổng kết làm tròn một chữ số rồi xét đạt từ 5,0 | Báo lệch trọng số, điểm sai, xung đột phiên bản. Không ghi một phần lô lỗi |
| R07 | Giảng viên công bố, sửa, công bố lại. Sinh viên mở chuông và xem kết quả | Chưa công bố không thấy điểm. Sau sửa vẫn thấy bản cũ đến khi công bố lại. Mỗi lần công bố thành công tạo một thông báo cho từng sinh viên đang học, đánh dấu đọc được | Chặn công bố chưa có cấu hình, lớp rỗng, bản cũ hoặc không thay đổi. Không rò điểm nháp, kể cả qua thông báo |
| R08 | Giảng viên xem thống kê và xuất Excel | Sĩ số, thiếu điểm, trung bình và tỷ lệ đạt khớp bảng điểm hiện hành. Hai chỉ số cuối chỉ tính người đủ điểm. Biểu đồ lọc được danh sách. Tệp `.xlsx` mở được, giữ dấu tiếng Việt, điểm trống và số 0 | Không có tổng kết hiển thị —, không chia cho 0. Từ chối xuất lớp ngoài quyền |
| R09 | Sinh viên và giảng viên xem lịch tuần | Lọc năm học/học kỳ, đổi tuần, xem thứ 2 đến chủ nhật, đúng ngày và giờ của lớp đang học hoặc phụ trách. Rút lớp biến mất khỏi lịch | Tuần rỗng có lời giải thích và cách quay lại hôm nay |
| R10 | Giảng viên và admin lọc dashboard theo học kỳ và tương tác biểu đồ | Bốn KPI và biểu đồ cập nhật cùng tập dữ liệu. Giảng viên chỉ thấy lớp phụ trách, admin xem tổng hợp hệ thống và đi tới danh sách quản lý tương ứng | Bộ lọc trống có cách xóa. Không suy ra quyền đọc bảng điểm cá nhân từ dashboard admin |
| R11 | Cả ba sử dụng ở 375, 768, 1280 px | Sáng/tối được nhớ, bàn phím dùng được, không tràn trang, báo tải, rỗng, lỗi, thành công. Thao tác lặp không tạo dữ liệu trùng | Mất kết nối cho thử lại, không báo thành công giả, focus trở lại nơi thao tác |
| R12 | Người demo khởi tạo dữ liệu mẫu | Có ba vai trò, nhiều học kỳ, nhiều trạng thái lớp, lịch trùng, lịch sử rút, điểm thiếu/đủ, bản công bố và bản sửa, thông báo, biểu đồ có ý nghĩa. Chạy seed lại không nhân bản | Không ghi đè tài khoản thật, không reset DB, không đưa bí mật vào Git |
| R13 | Admin tổ chức khoa, ngành và bộ môn | Sinh viên có một ngành, khoa suy ra từ ngành. Giảng viên có một khoa công tác và có thể tham gia nhiều bộ môn ở các khoa khác nhau. Bộ môn quản lý nhiều lớp học phần, có thể giao lớp cho giảng viên khoa khác | Chặn bộ môn trùng hoặc không tồn tại. Tài khoản chờ phân công không có quyền của đơn vị |
| R14 | Admin lập lớp hành chính, gán cố vấn và sinh viên | Lớp gắn với một ngành và một khóa. Sinh viên thuộc tối đa một lớp cùng ngành, giảng viên thấy các lớp mình cố vấn, admin thấy mọi lớp | Chặn cố vấn khác khoa hoặc bị khóa. Chuyển sinh viên trước khi đổi ngành của lớp và chuyển cố vấn trước khi đổi khoa, khóa hoặc đổi vai trò người phụ trách |
| R15 | Sinh viên, giảng viên gửi phản hồi hoặc báo cáo tới một bộ môn, khoa hoặc bộ phận quản lý hệ thống | Lưu phiếu, gửi thông báo trong ứng dụng cho thành viên tiếp nhận đang hoạt động trừ người gửi. Khi có trả lời, tác giả được thông báo | Chặn đơn vị không có người nhận, tự trả lời, trả lời lần hai và truy cập phiếu hoặc tệp ngoài quyền |

## Giả định triển khai để hợp đồng có thể kiểm thử

- Một tài khoản có một vai trò hiện hành, mỗi lớp có một giảng viên phụ trách. Mã số tài khoản và mã lớp duy nhất toàn hệ thống. Người dùng chọn mã số khi đăng ký. Email và mã số không phân biệt hoa thường. Không cho đổi vai trò sinh viên khi còn bất kỳ hồ sơ đăng ký bảo lưu nào để tránh mất quyền khôi phục. Phải phân công lại lớp trước khi chuyển vai trò giảng viên.
- Lịch tuần lặp trong khoảng ngày bắt đầu và kết thúc của lớp, mỗi ca có thứ và giờ bắt đầu/kết thúc. Hai ca tiếp giáp không trùng. Không dùng tên học kỳ để bỏ qua giao nhau thực tế. Không áp đặt kiểm tra lịch giảng viên khi phân công. Mỗi lớp có tối đa một buổi điểm danh mỗi ngày, có thể là buổi học bù trong khoảng ngày lớp.
- Điểm và trọng số nhận tối đa hai chữ số thập phân. Có thể công bố khi một số sinh viên thiếu điểm. Đổi cấu hình giữ điểm của thành phần giữ nguyên ID, không cho xóa thành phần đã có điểm. Bản công bố độc lập cấu hình hiện tại. Khi rút, sinh viên không còn truy cập chi tiết lớp. Đăng ký lại phục hồi bản công bố gần nhất của chính mình, kể cả nếu vắng mặt trong lần công bố sau.
- Chỉ Vắng được tính vào số buổi vắng. Thống kê học vụ dùng đăng ký đang hoạt động và điểm nháp mới nhất ở phía giảng viên. Xuất Excel cùng dữ liệu ấy, ghi rõ trạng thái công bố. Thông báo trong ứng dụng, cập nhật khi tải lại hoặc truy vấn định kỳ.

## Ngoài phạm vi

Không thêm thanh toán, học phí, chat, học liệu, thi trực tuyến, gửi email/SMS, xếp lịch tự động, nhập Excel, đăng nhập bên thứ ba hay quy trình phê duyệt. Không có yêu cầu P1 riêng được chốt. Không hoãn các tính năng bổ sung đã yêu cầu.

## Mở rộng hồ sơ, điểm danh và phổ điểm

- Hồ sơ riêng gồm thông tin chung, định danh, nơi sinh, quê quán, địa chỉ thường trú và học vụ. Các thông tin tự khai không thay đổi quyền hoặc dữ liệu lớp. Chỉ chủ tài khoản có quyền xem và cập nhật, số định danh và hộ chiếu được che khi hiển thị.
- Giảng viên chiếu mã cho buổi đã chọn, đóng hoặc cấp lại. Mỗi mã ngẫu nhiên có 256 bit, máy chủ chỉ lưu SHA-256 và kiểm tra hạn 5 phút cùng quyền phụ trách. Chỉ ghi Có mặt cho chính sinh viên đang đăng ký và chưa được đánh dấu. Thao tác khóa lớp, tăng phiên bản và giữ quyền sửa thủ công của giảng viên.
- Dashboard giảng viên và thống kê lớp dùng chung bảng phổ điểm. Gộp 11 ô API thành [0,4), [4,5), [5,7), [7,8), [8,9), [9,10]. Mỗi cột có số lượng, thanh so sánh, tỷ lệ và thao tác lọc. Không tính điểm thiếu.


## Cơ cấu đào tạo và phản hồi

- Đăng ký sinh viên phải chọn ngành. Tạo giảng viên phải chọn khoa. Khi đổi vai trò, quản trị viên phải cung cấp phân công tương ứng với vai trò mới. Chỉ tài khoản cũ có thể chờ phân công. Khoa và ngành trên hồ sơ lấy từ phân công chính thức. Chữ tự khai trong hồ sơ cũ không quyết định tư cách thành viên.
- Lớp hành chính độc lập với đăng ký lớp tín chỉ. Quyền cố vấn cho xem danh sách và đăng thông báo lớp hành chính, không cấp quyền xem điểm hay sửa điểm danh của các lớp học phần khác. Bộ môn của lớp tín chỉ có thể được chọn khi tạo lớp hoặc gán sau.
- Hộp thư hiển thị phiếu do mình gửi và phiếu thuộc đơn vị mình đang xử lý. Giảng viên xử lý phiếu gửi tới khoa hoặc bộ môn của mình. Quản trị viên xử lý phiếu gửi tới bộ phận quản lý hệ thống. Quyền xem phiếu, tải tệp và mở thông báo được kiểm lại sau khi chuyển đơn vị.
- Phiếu gồm chủ đề, tiêu đề tùy chọn, đơn vị nhận, nội dung và tối đa 5 tệp PDF, PNG hoặc JPEG, mỗi tệp tối đa 5 MB. Trạng thái chưa trả lời hoặc đã trả lời phụ thuộc vào thời điểm phản hồi của đơn vị.

## Học liệu và thông báo lớp

- Cố vấn gửi thông báo có tiêu đề, nội dung và tùy chọn một tệp dưới 10 MiB từ lớp hành chính. Giảng viên đăng tài liệu từ lớp học phần đang dạy bằng một tệp dưới 50 MiB, một liên kết hoặc cả hai, có thể kèm lời nhắn.
- Sinh viên nhận thông báo trong tài khoản khi có bài đăng mới của lớp. Chuyển lớp hành chính hay rút đăng ký làm mất quyền xem bài, thông báo và tệp tương ứng. Thành viên mới xem được bài trước đây nhưng không nhận lại thông báo cũ.
- Thư viện chung do quản trị viên quản lý, có ba mẫu tải về. Thêm tài liệu thư viện không gửi thông báo hàng loạt.

## Thư viện, duyệt sinh viên, lịch học và công bố tự động

- Bìa tài liệu có tiêu đề, người đăng, năm và định dạng. Phân loại tự động theo nhan đề, lọc theo danh mục và nguồn. Tài khoản chờ duyệt có nhóm riêng ở đầu danh sách theo bộ lọc hiện tại.
- Tìm kiếm bỏ dấu và phân biệt thứ tự ưu tiên theo độ khớp. Giữ nguyên dấu khi hiển thị.
- Tuần 1 chứa ngày bắt đầu sớm nhất trong các lớp của học kỳ theo phạm vi người dùng. Cả hai vai trò có thể chuyển đến tuần hoặc chọn ngày cụ thể.
- Giảng viên đặt, thay đổi hoặc hủy lịch của phiên bản nháp đã lưu trước giờ công bố. Nhập theo giờ Việt Nam. Lịch không còn hiệu lực khi sửa điểm, trọng số, thay đổi sĩ số đăng ký, chuyển giảng viên, khóa giảng viên hoặc công bố thủ công.
