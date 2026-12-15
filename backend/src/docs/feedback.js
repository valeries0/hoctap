const uuid = { type: 'string', format: 'uuid' };
const text = { type: 'string' };
const timestamp = { type: 'string', format: 'date-time' };
const message = { type: 'string', minLength: 1, maxLength: 4000 };
const unit = { type: 'object', properties: { id: uuid, code: text, name: text } };
const person = { type: 'object', properties: { id: uuid, code: text, fullName: text } };
const ref = name => ({ $ref: '#/components/schemas/' + name });
const array = items => ({ type: 'array', items });
const schemas = {
  FeedbackEntry: {
    type: 'object',
    description: 'Nếu cả faculty và department đều null, phòng quản lý hệ thống tiếp nhận.',
    properties: {
      id: uuid, author: person, title: text, topic: text, body: text, createdAt: timestamp,
      reply: { ...text, nullable: true }, responder: { ...person, nullable: true },
      repliedAt: { ...timestamp, nullable: true }, faculty: { ...unit, nullable: true },
      department: { ...unit, nullable: true }, files: array({ type: 'object', properties: { id: uuid, name: text } }),
    },
  },
  FeedbackInput: {
    type: 'object', additionalProperties: false, required: ['topic', 'body', 'target'],
    properties: {
      topic: { ...text, minLength: 1, maxLength: 80 }, title: { ...text, maxLength: 160 }, body: message,
      target: { ...text, description: 'SYSTEM, FACULTY:<uuid> hoặc DEPARTMENT:<uuid>.' },
    },
  },
};
const json = schema => ({ 'application/json': { schema } });
const defaults = { tags: ['Phản hồi'], security: [{ bearerAuth: [] }] };
const idParam = name => ({ name, in: 'path', required: true, schema: uuid });
const errors = {
  400: { description: 'Dữ liệu không hợp lệ.' },
  401: { description: 'Cần đăng nhập.' },
  403: { description: 'Sai vai trò.' },
};
const paths = {
  '/api/feedback/destinations': {
    get: {
      ...defaults, summary: 'Đơn vị có người tiếp nhận cho sinh viên và giảng viên',
      responses: {
        ...errors, 200: {
          description: 'Các đơn vị có ít nhất một nhân sự đang hoạt động khác người gửi.',
          content: json({ type: 'object', properties: {
            faculties: array(unit), departments: array(unit), system: { type: 'boolean' },
          } }),
        },
      },
    },
  },
  '/api/feedback': {
    get: {
      ...defaults, summary: 'Xem các phản hồi đã gửi hoặc thuộc đơn vị đang phụ trách',
      responses: {
        ...errors, 200: { description: 'Gần nhất trước.', content: json({
          type: 'object', properties: { items: array(ref('FeedbackEntry')) },
        }) },
      },
    },
    post: {
      ...defaults, summary: 'Gửi phản hồi, báo cáo và thông báo đến nhân sự đơn vị',
      requestBody: {
        required: true,
        content: {
          ...json(ref('FeedbackInput')),
          'multipart/form-data': {
            schema: {
              ...schemas.FeedbackInput, properties: {
                ...schemas.FeedbackInput.properties,
                files: { ...array({ type: 'string', format: 'binary' }), maxItems: 5, description: 'Ảnh PNG, JPEG hoặc PDF, mỗi tệp tối đa 5 MB.' },
              },
            },
          },
        },
      },
      responses: {
        ...errors, 201: { description: 'Đã gửi.', content: json(ref('FeedbackEntry')) },
        409: { description: 'Không có người tiếp nhận.' },
      },
    },
  },
  '/api/feedback/{id}/reply': {
    post: {
      ...defaults, summary: 'Trả lời một lần và thông báo cho tác giả', parameters: [idParam('id')],
      requestBody: { required: true, content: json({
        type: 'object', required: ['reply'], properties: { reply: message }, additionalProperties: false,
      }) },
      responses: {
        ...errors, 200: { description: 'Đã trả lời.', content: json(ref('FeedbackEntry')) },
        404: { description: 'Không thuộc phạm vi xử lý.' }, 409: { description: 'Đã có câu trả lời.' },
      },
    },
  },
  '/api/feedback/{id}/files/{fileId}': {
    get: {
      ...defaults, summary: 'Tải tệp đính kèm khi còn quyền xem', parameters: [idParam('id'), idParam('fileId')],
      responses: {
        ...errors, 200: {
          description: 'Tệp tải xuống.',
          content: { 'application/octet-stream': { schema: { type: 'string', format: 'binary' } } },
        },
        404: { description: 'Không tìm thấy tệp hoặc không được xem.' },
      },
    },
  },
};

module.exports = { schemas, paths };
