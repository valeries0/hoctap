## Yêu cầu bắt buộc

Website phục vụ hai nhóm chính. Sinh viên đăng ký lớp và theo dõi kết quả của mình. Giảng viên quản lý danh sách sinh viên, điểm danh và bảng điểm của từng lớp được giao. Giữ stack của template gồm React 19, Vite 8, Tailwind 4, Express 5, Prisma 6 và PostgreSQL 16.

- **Tài khoản và quyền truy cập.** Có đăng ký, đăng nhập, đăng xuất và quản lý hồ sơ cá nhân. Tài khoản tự đăng ký nhận quyền thông thường. Máy chủ băm mật khẩu, thu hồi phiên khi đăng xuất và kiểm tra quyền trên từng bản ghi. Giao diện gọi REST API và hiển thị lý do khi thao tác bị từ chối.
- **Lớp học phần.** Giảng viên tạo lớp với mã lớp, tên học phần, học kỳ, năm học, lịch học và sĩ số tối đa. Giảng viên mở hoặc đóng đăng ký. Sinh viên tìm lớp theo mã, tên học phần hoặc học kỳ.
- **Đăng ký và rút lớp.** Sinh viên chỉ đăng ký được khi lớp đang mở, còn chỗ và chưa có tên mình. Sinh viên được rút khi lớp còn mở. Sĩ số phải khớp danh sách thực tế, kể cả khi hai người cùng đăng ký chỗ cuối.
- **Điểm danh.** Giảng viên tạo buổi học theo ngày và ghi “Có mặt”, “Vắng” hoặc “Có phép”. Khi sửa, hệ thống chỉ cập nhật đúng sinh viên trong đúng buổi. Sinh viên tra cứu số buổi vắng của mình theo lớp.
- **Điểm và công bố.** Tổng trọng số các thành phần phải bằng 100%. Giảng viên nhập hoặc sửa điểm từ 0 đến 10. Ô chưa nhập hiển thị “Chưa có điểm”. Hệ thống chỉ tính tổng kết khi đủ điểm thành phần. Sau khi giảng viên công bố, sinh viên xem điểm chi tiết, điểm tổng kết và kết quả đạt hoặc chưa đạt theo ngưỡng 5,0.
- **Thống kê lớp.** Giảng viên xem sĩ số, số sinh viên còn thiếu điểm, điểm trung bình lớp và tỷ lệ đạt. Các chỉ số dựa trên điểm tổng kết chỉ tính những sinh viên đã có điểm tổng kết.

## Sáu điểm cần chốt

1. Tài khoản giảng viên được cấp bằng cách nào, và giảng viên có tự phụ trách mọi lớp mình tạo hay còn cần được phân công lớp do người khác tạo?
2. Ba tác vụ nào cần ưu tiên khi demo? Tôi đề xuất mở đầu bằng luồng giảng viên tạo và mở lớp → sinh viên tìm và đăng ký → giảng viên thấy tên sinh viên và sĩ số mới sau khi tải lại.
3. Nếu sinh viên rút khi lớp vẫn mở nhưng đã có điểm hoặc điểm danh, hệ thống cần xử lý các bản ghi đó thế nào, kể cả khi sinh viên đăng ký lại?
4. Điểm tổng kết được làm tròn đến mấy chữ số, xét đạt trước hay sau khi làm tròn, và nếu giảng viên sửa điểm đã công bố thì sinh viên thấy ngay hay phải chờ công bố lại?
5. Sinh viên và giảng viên chủ yếu dùng thiết bị nào, và có mẫu giao diện hoặc phong cách nào cần theo hay tránh?
6. Ngoài đề đã ghi, có dữ liệu mẫu, tích hợp, hạn nộp hoặc tiêu chí chấm nào cần đáp ứng không?
