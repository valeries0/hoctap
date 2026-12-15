const { deterministicUuid } = require('./demoData');

const samples = [
  {
    title: 'Giáo trình nhập môn Web • HTTP',
    message: 'Tóm tắt vòng đời một yêu cầu và bài thực hành với công cụ mạng của trình duyệt.',
    fileName: 'nhap-mon-http.txt',
    text: `Một lượt truy cập web
1. Trình duyệt xác định địa chỉ máy chủ từ tên miền, thiết lập kết nối.
2. Với HTTPS, hai bên thỏa thuận kênh mã hóa và trình duyệt xác minh chứng chỉ máy chủ.
3. Yêu cầu HTTP gồm phương thức, đường dẫn, các tiêu đề và có thể có nội dung.
4. Máy chủ trả mã trạng thái, tiêu đề và dữ liệu. Trình duyệt xử lý HTML, CSS và JavaScript.

Thực hành
Mở thẻ Network (Mạng), tải lại trang và tìm tệp CSS. Ghi phương thức, mã trạng thái và Content-Type.
Tải lại lần thứ hai. Tài nguyên nào được lấy từ bộ nhớ đệm? Kiểm tra Cache-Control để giải thích.`,
  },
  {
    title: 'Bài tập cơ sở dữ liệu • Truy vấn SQL',
    message: 'Luyện phép nối, đếm theo nhóm và tìm lớp chưa có người đăng ký.',
    fileName: 'bai-tap-sql.txt',
    text: `Cho hai bảng Lop(ma_lop, ten_lop) và DangKy(ma_lop, ma_sv), khóa chính tương ứng là ma_lop và (ma_lop, ma_sv).
1. Hiển thị mã, tên lớp và số sinh viên của từng lớp, kể cả lớp trống.
2. Tìm các lớp chưa có sinh viên.
3. Thử thêm hai đăng ký cho cùng một cặp mã lớp, mã sinh viên. Giải thích kết quả.

Gợi ý câu 1
SELECT l.ma_lop, l.ten_lop, COUNT(d.ma_sv) AS si_so
FROM Lop l LEFT JOIN DangKy d ON l.ma_lop = d.ma_lop
GROUP BY l.ma_lop, l.ten_lop;

Câu hỏi mở rộng. Vì sao COUNT(*) cho kết quả khác COUNT(d.ma_sv) khi lớp chưa có sinh viên?`,
  },
  {
    title: 'Biểu mẫu kế hoạch ôn tập',
    message: 'Tải tệp CSV và mở trong ứng dụng bảng tính để theo dõi tiến độ hằng tuần.',
    fileName: 'ke-hoach-on-tap.csv',
    text: 'Tuần,Học phần,Nhiệm vụ,Thời lượng (phút),Trạng thái\r\n1,Lập trình Web,Thực hành HTTP,45,Đã hoàn thành\r\n2,Cơ sở dữ liệu,Viết truy vấn SQL,60,Đang học\r\n3,Cấu trúc dữ liệu,So sánh các thuật toán sắp xếp,90,Chưa bắt đầu',
  },
];

function demoLibrary(dataset) {
  return samples.map(({ text, ...item }) => {
    const data = Buffer.from('\uFEFF' + text + '\n');
    const id = deterministicUuid(dataset.namespace.raw, 'library', item.fileName);
    return { id, authorId: dataset.accounts.admin.id, ...item, fileSize: data.length, data };
  });
}

module.exports = { demoLibrary };
