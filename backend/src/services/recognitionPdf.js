const PDFDocument = require('pdfkit');
const { buffer } = require('node:stream/consumers');

module.exports = function recognitionPdf(student) {
  const doc = new PDFDocument({ size: 'A4', margin: 48, info: { Title: 'Công nhận kết quả học tập' } });
  doc.registerFont('regular', require.resolve('dejavu-fonts-ttf/ttf/DejaVuSans.ttf'));
  doc.registerFont('bold', require.resolve('dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf'));
  const blue = '#164b93';
  const ink = '#172b46';
  const date = new Date().toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
  const term = student.courses[0];
  const write = (value, x, y, width, align = 'left') => doc.text(String(value), x, y, { width, align });
  const columns = [[54, 115], [175, 202], [382, 40], [428, 40], [472, 71]];
  function row(values, y) {
    values.forEach((value, index) => write(value, columns[index][0], y, columns[index][1], index < 2 ? 'left' : 'center'));
  }
  function header() {
    doc.font('bold').fontSize(10).fillColor(blue);
    write('HOCTAP   /   PHÒNG ĐÀO TẠO', 48, 48, 330);
    doc.font('regular');
    write('Ngày lập ' + date, 378, 48, 169, 'right');
    doc.font('bold').fontSize(17).fillColor(ink);
    write('CÔNG NHẬN KẾT QUẢ HỌC TẬP', 48, 82, 499, 'center');
    doc.font('regular').fontSize(11);
    write(term.semester + '   •   Năm học ' + term.academicYear, 48, 110, 499, 'center');
    doc.moveDown();
    for (const line of [
      'Sinh viên: ' + student.fullName + '   •   ' + student.code,
      'Lớp hành chính: ' + (student.homeroom || '—'),
      'Khoa: ' + (student.faculty || '—'),
      'Ngành: ' + (student.major || '—'),
    ]) doc.text(line, 48, doc.y, { width: 499, paragraphGap: 4 });
    const y = doc.y + 14;
    doc.rect(48, y, 499, 25).fill(blue);
    doc.font('bold').fontSize(9).fillColor('white');
    row(['Mã lớp', 'Học phần', 'TC', 'Điểm', 'Kết quả'], y + 7);
    doc.font('regular').fillColor(ink);
    return y + 25;
  }
  let y = header();
  for (const c of student.courses) {
    const height = 16 + Math.max(doc.heightOfString(c.code, { width: 115 }), doc.heightOfString(c.name, { width: 202 }));
    if (y + height > 683) {
      doc.addPage();
      y = header();
    }
    row([c.code, c.name, c.credits, c.finalScore.toFixed(1).replace('.', ','), c.passed ? 'Đạt' : 'Không đạt'], y + 8);
    y += height;
    doc.moveTo(48, y).lineTo(547, y).strokeColor('#cbd5e1').stroke();
  }
  const credits = student.courses.reduce((n, c) => n + (c.passed ? c.credits : 0), 0);
  doc.font('bold').fontSize(10);
  write('Số tín chỉ đạt trong phiếu: ' + credits, 48, y + 14, 499);
  doc.font('regular').fontSize(9).fillColor(blue);
  write('Biểu mẫu tham khảo · Chỉ gồm kết quả đã công bố của các lớp đã kết thúc.\nCần xác nhận của nhà trường để sử dụng chính thức.', 48, y + 42, 499);
  doc.end();
  return buffer(doc);
};
