const text = { type: 'string' };
const id = { ...text, format: 'uuid' };
const date = { ...text, format: 'date' };
const term = { academicYear: text, semester: text };
const input = {
  classId: id, date, time: { ...text, pattern: '^([01][0-9]|2[0-3]):[0-5][0-9]$' },
  method: { ...text, enum: ['Vấn đáp', 'Tiểu luận', 'Tự luận', 'Thực hành'] },
  room: { ...text, pattern: '^[0-9]{3}-A[1-3]$' },
};
const course = { id, ...term, code: text, name: text, endsOn: date, studentCount: { type: 'integer', minimum: 0 } };
const exam = {
  ...course, ...input, round: { type: 'integer', minimum: 1 },
  status: { ...text, enum: ['Đang chờ', 'Hôm nay', 'Đã qua'] },
};
const object = (properties, optional = {}) => ({
  type: 'object', properties: { ...properties, ...optional }, required: Object.keys(properties),
});
const json = schema => ({ 'application/json': { schema } });
const access = { tags: ['Lịch thi'], security: [{ bearerAuth: [] }] };
const errors = { 401: { description: 'Chưa đăng nhập' }, 403: { description: 'Không có quyền' } };
module.exports = {
  '/api/exams': {
    get: {
      ...access, summary: 'Danh sách lớp và lịch thi của tôi, chỉ sinh viên nhận điểm và công nợ cá nhân',
      description: 'Chỉ khi đợt thi đã qua ngày thi theo giờ Việt Nam và lớp đã công bố điểm thì lịch thi mới hiển thị điểm và KQHT.',
      responses: {
        ...errors, 200: { description: 'Các kỳ được phép xem', content: json(object({
          today: date, currentTerm: { ...object(term), nullable: true },
          classes: { type: 'array', items: object(course) },
          items: { type: 'array', items: object(exam, {
            paid: { type: 'boolean' }, passed: { type: 'boolean', nullable: true }, score: { type: 'number', nullable: true },
          }) },
        })) },
      },
    },
    post: {
      ...access, summary: 'Giảng viên tạo đợt thi sau ngày kết thúc lớp',
      requestBody: { required: true, content: json({ ...object(input), additionalProperties: false }) },
      responses: {
        ...errors, 201: { description: 'Đã tạo', content: json(object(exam)) },
        400: { description: 'Ngày hoặc dữ liệu không hợp lệ' }, 404: { description: 'Không tìm thấy lớp' },
        409: { description: 'Lớp đã có đợt thi vào giờ này' },
      },
    },
  },
};
