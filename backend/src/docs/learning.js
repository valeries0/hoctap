const text = { type: 'string' };
const uuid = { ...text, format: 'uuid' };
const time = { ...text, format: 'date-time' };
const binary = { ...text, format: 'binary' };
const title = { ...text, minLength: 1, maxLength: 160 };
const message = { ...text, maxLength: 4000 };
const url = { ...text, format: 'uri', maxLength: 2048, description: 'Địa chỉ HTTP hoặc HTTPS.' };
const item = { $ref: '#/components/schemas/LearningPost' };
const schemas = {
  LearningPost: {
    type: 'object',
    properties: {
      id: uuid, title, createdAt: time, message: { ...message, nullable: true }, url: { ...url, nullable: true },
      fileName: { ...text, nullable: true }, fileSize: { type: 'integer', nullable: true, description: 'Số byte.' },
      author: { type: 'object', properties: { fullName: text } },
      class: { type: 'object', nullable: true, properties: { id: uuid, name: text, code: text } },
    },
  },
  LearningNotice: {
    type: 'object', required: ['id', 'kind', 'classCode', 'className', 'createdAt', 'readAt', 'canOpen'],
    properties: {
      id: uuid, kind: { ...text, enum: ['MATERIAL', 'ANNOUNCEMENT'] },
      classCode: text, className: { ...text, description: 'Tiêu đề bài đăng.' },
      classId: uuid, materialId: uuid, homeroomId: uuid, announcementId: uuid,
      createdAt: time, readAt: { ...time, nullable: true }, canOpen: { type: 'boolean' },
    },
  },
};
const defaults = { tags: ['Tài liệu và thông báo lớp'], security: [{ bearerAuth: [] }] };
const id = { name: 'id', in: 'path', required: true, schema: uuid };
const errors = {
  400: { description: 'Dữ liệu không hợp lệ.' }, 401: { description: 'Cần đăng nhập.' },
  403: { description: 'Không được phép đăng cho phạm vi này.' }, 404: { description: 'Không tìm thấy hoặc không có quyền xem.' },
};
const json = schema => ({ 'application/json': { schema } });
function collection(room) {
  const file = { ...binary, description: 'Một tệp PDF, TXT/CSV UTF-8, PNG, JPEG, ZIP, DOCX, PPTX hoặc XLSX dưới ' + (room ? 10 : 50) + ' MiB.' };
  const input = {
    type: 'object', additionalProperties: false, required: room ? ['title', 'message'] : ['title'],
    properties: room ? { title, message: { ...message, minLength: 1 }, file } : { title, message, file, url, classId: uuid },
  };
  return {
    get: {
      ...defaults,
      summary: room ? 'Xem thông báo của lớp hành chính' : 'Tài liệu thư viện và học phần theo quyền hiện tại',
      parameters: room ? [id] : [{ name: 'classId', in: 'query', schema: uuid, description: 'Chỉ xem học phần này.' }],
      responses: {
        ...errors,
        200: { description: 'Mới nhất trước.', content: json({ type: 'object', properties: { items: { type: 'array', items: item } } }) },
      },
    },
    post: {
      ...defaults, parameters: room ? [id] : [],
      summary: room ? 'Cố vấn đăng thông báo cho sinh viên của lớp' : 'Đăng tài liệu bằng tệp hoặc liên kết, có thể kèm cả hai',
      description: room ? 'Kèm tối đa một tệp.' : 'Giảng viên phải gửi classId của lớp đang dạy. Quản trị viên bỏ classId để đăng vào thư viện chung.',
      requestBody: { required: true, content: { 'multipart/form-data': { schema: input } } },
      responses: {
        ...errors, 201: { description: 'Đã đăng.', content: json(item) },
        413: { description: 'Tệp đạt hoặc vượt ngưỡng dung lượng.' },
      },
    },
  };
}

function download(summary) {
  return {
    get: {
      ...defaults, summary, parameters: [id],
      responses: { ...errors, 200: { description: 'Tải xuống.', content: { 'application/octet-stream': { schema: binary } } } },
    },
  };
}

module.exports = {
  schemas,
  paths: {
    '/api/materials': collection(false),
    '/api/homerooms/{id}/announcements': collection(true),
    '/api/materials/{id}/file': download('Tải tệp tài liệu'),
    '/api/announcements/{id}/file': download('Tải tệp đính kèm thông báo'),
  },
};
