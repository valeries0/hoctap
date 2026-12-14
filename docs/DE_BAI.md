# hoctap

Website quản lý lớp học phần và kết quả học tập

# Yêu cầu chung
- Hình thức thực hiện: Web full-stack.
Phần làm ở nhà chiếm khối lượng lớn các chức năng, gồm quản lý tài khoản, phân quyền, xử lý nghiệp vụ, tra cứu và thống kê..v.v. Yêu cầu có thể dễ dàng mở rộng trên ứng dụng đã xây dựng.
- Front-end: Sử dụng HTML, CSS, JavaScript, có thể dùng React hoặc Vue.js... Xây dựng giao diện đăng ký, đăng nhập, đăng xuất và các màn hình nghiệp vụ phù hợp với từng vai trò. Biểu mẫu có kiểm tra dữ liệu và hiển thị lý do khi thao tác bị từ chối.
- Back-end: Chọn Node.js (Express/NestJS), PHP (Laravel), Python (Django/Flask) hoặc Java (Spring Boot)... Máy chủ xử lý xác thực, kiểm tra quyền truy cập và thực hiện các quy tắc nghiệp vụ.
- Sử dụng cơ sở dữ liệu, có thể dùng NoSQL như MongoDB hoặc cơ sở dữ liệu quan hệ SQL như MySQL, PostgreSQL, SQL Server,…
- Xác thực tài khoản: Có chức năng đăng ký, đăng nhập (login) và đăng xuất (logout). Mật khẩu được băm trước khi lưu. Hệ thống duy trì trạng thái đăng nhập bằng session hoặc token. Sau khi đăng xuất, người dùng phải đăng nhập lại để tiếp sử dụng các chức năng cần xác thực.
- Phân quyền: Xây dựng ít nhất hai vai trò phù hợp với đề bài. Tài khoản tự đăng ký được cấp vai trò người dùng thông thường. Máy chủ kiểm tra quyền khi xử lý yêu cầu, bao gồm quyền thực hiện thao tác và quyền xem dữ liệu cá nhân.
- RESTful API: Giao diện gọi API để đọc và cập nhật dữ liệu. Các API chính phải kiểm tra dữ liệu đầu vào, trả kết quả xử lý và thông báo rõ nguyên nhân khi thao tác không hợp lệ

# Yêu cầu cụ thể chức năng xây dựng website quản lý lớp học phần và kết quả học tập
- Tài khoản và hồ sơ: Sinh viên quản lý thông tin cá nhân, xem các lớp đang học và kết quả của mình. Giảng viên quản lý lớp học phần được giao, danh sách sinh viên và bảng điểm của lớp.
- Quản lý lớp học phần: Giảng viên tạo lớp gồm mã lớp, tên học phần, học kỳ, năm học, lịch học và sĩ số tối đa. Cho phép mở hoặc đóng đăng ký và tìm lớp theo mã, tên học phần hoặc học kỳ.
- Đăng ký lớp: Sinh viên đăng ký khi lớp còn chỗ và đang mở đăng ký. Hệ thống chặn đăng ký
trùng, cập nhật sĩ số và cho phép rút đăng ký trong thời gian lớp còn mở.
- Quản lý buổi học và điểm danh: Giảng viên lập danh sách buổi học theo ngày, ghi nhận “Có
mặt”, “Vắng” hoặc “Có phép” cho từng sinh viên. Khi sửa kết quả, cập nhật đúng bản ghi của
sinh viên trong buổi đã chọn.
- Thiết lập và nhập điểm: Giảng viên khai báo các thành phần điểm và trọng số, với tổng trọng
số bằng 100%. Cho phép nhập, sửa điểm từ 0 đến 10 cho từng sinh viên trong lớp. Điểm chưa
nhập được hiển thị là “Chưa có điểm”.
- Tính và công bố kết quả: Chỉ tính điểm tổng kết khi có đủ điểm thành phần. Giảng viên chọn
thời điểm công bố để sinh viên xem điểm chi tiết, điểm tổng kết và kết quả đạt hoặc chưa đạt
theo ngưỡng 5,0.
- Tra cứu và thống kê: Sinh viên tra cứu điểm và số buổi vắng của mình theo lớp. Giảng viên
xem sĩ số, số sinh viên còn thiếu điểm, điểm trung bình lớp và tỷ lệ đạt trong số sinh viên đã có
điểm tổng kết.

# Yếu tố thêm: có thể tham khảo các web chức năng tương tự để project tốt hơn