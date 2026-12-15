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
  {
    title: 'Bài giảng • Kiến trúc máy tính',
    message: 'Tổng hợp kiến thức về bộ xử lý, bộ nhớ đệm và chu trình lệnh trong kiến trúc CPU hiện đại.',
    fileName: 'kien-truc-may-tinh.txt',
    text: 'Kiến trúc máy tính nghiên cứu cách phần cứng được tổ chức để thực thi chương trình. CPU gồm khối điều khiển, khối số học logic và các thanh ghi. Chu trình lệnh gồm nạp, giải mã, thực thi và ghi kết quả.\n\nBộ nhớ phân cấp theo tốc độ và dung lượng: thanh ghi nhanh nhất, rồi đến bộ nhớ đệm L1 L2 L3, bộ nhớ chính và ổ đĩa. Bộ nhớ đệm giảm độ trễ truy cập bằng cách lưu dữ liệu hay dùng.\n\nVí dụ: khi chạy vòng lặp cộng mảng, dữ liệu được nạp dần vào cache nên các lần lặp sau nhanh hơn nhiều so với đọc thẳng từ RAM.',
  },
  {
    title: 'Giáo trình • Mạng máy tính',
    message: 'Trình bày mô hình TCP/IP, địa chỉ IP, định tuyến và các giao thức tầng ứng dụng phổ biến.',
    fileName: 'mang-may-tinh.txt',
    text: 'Mạng máy tính kết nối các thiết bị để trao đổi dữ liệu. Mô hình TCP/IP gồm bốn tầng: ứng dụng, giao vận, mạng và liên kết dữ liệu. Mỗi tầng đảm nhận một nhiệm vụ riêng và đóng gói dữ liệu trước khi chuyển xuống.\n\nĐịa chỉ IP định danh thiết bị trong mạng, còn định tuyến chọn đường đi cho gói tin qua các router. Giao thức TCP đảm bảo truyền tin cậy có thứ tự, trong khi UDP phù hợp khi cần tốc độ như truyền video trực tiếp.\n\nVí dụ: khi mở một trang web, trình duyệt gửi yêu cầu HTTP, dữ liệu được chia thành gói tin TCP, định tuyến qua nhiều router rồi tái lắp tại máy đích.',
  },
  {
    title: 'Bài tập • Giải thuật sắp xếp',
    message: 'Hướng dẫn phân tích độ phức tạp và chọn giải thuật sắp xếp phù hợp với từng bài toán.',
    fileName: 'giai-thuat-sap-xep.txt',
    text: 'Sắp xếp là thao tác sắp lại các phần tử theo thứ tự tăng hoặc giảm. Các giải thuật cơ bản gồm nổi bọt, chèn và chọn với độ phức tạp trung bình O(n bình phương), phù hợp dữ liệu nhỏ.\n\nVới dữ liệu lớn nên dùng sắp xếp nhanh, trộn hoặc vun đống đạt O(n log n). Sắp xếp nhanh chọn phần tử chốt rồi chia mảng thành hai phần, đệ quy sắp xếp từng phần, thường nhanh trong thực tế nhưng cần chú ý trường hợp xấu.\n\nVí dụ: sắp xếp danh sách điểm sinh viên giảm dần, với vài chục bản ghi dùng sắp xếp chèn là đủ nhanh và dễ cài đặt.',
  },
  {
    title: 'Bài giảng • Thiết kế giao diện',
    message: 'Nguyên tắc bố cục, màu sắc và khả năng truy cập giúp giao diện dễ dùng và thân thiện.',
    fileName: 'thiet-ke-giao-dien.txt',
    text: 'Thiết kế giao diện hướng tới trải nghiệm rõ ràng, nhất quán và dễ tiếp cận. Bố cục nên tạo điểm nhấn thị giác, giữ khoảng trắng hợp lý và phân cấp thông tin bằng kích thước chữ, độ đậm và màu.\n\nMàu sắc cần đủ tương phản giữa chữ và nền để đọc tốt, đồng thời dùng màu có chủ đích thay vì trang trí tràn lan. Khả năng truy cập đòi hỏi thao tác được bằng bàn phím, có nhãn cho biểu mẫu và mô tả thay thế cho hình ảnh.\n\nVí dụ: nút hành động chính dùng màu đậm nổi bật, còn nút phụ dùng viền nhạt để người dùng nhận ra ngay ưu tiên thao tác.',
  },
  {
    title: 'Tài liệu tham khảo • Kiểm thử phần mềm',
    message: 'Giới thiệu kiểm thử đơn vị, kiểm thử tích hợp và quy trình viết ca kiểm thử hiệu quả.',
    fileName: 'kiem-thu-phan-mem.txt',
    text: 'Kiểm thử phần mềm giúp phát hiện lỗi và đảm bảo chất lượng trước khi phát hành. Kiểm thử đơn vị kiểm tra từng hàm riêng lẻ, kiểm thử tích hợp kiểm tra sự phối hợp giữa các thành phần, còn kiểm thử chấp nhận xác nhận đáp ứng yêu cầu nghiệp vụ.\n\nMột ca kiểm thử tốt gồm điều kiện đầu vào, bước thực hiện và kết quả mong đợi. Nên bao phủ trường hợp biên và đầu vào bất thường chứ không chỉ luồng thuận lợi.\n\nVí dụ: kiểm thử hàm chia cần thử số dương, số âm và mẫu bằng không để đảm bảo xử lý lỗi chính xác.',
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
