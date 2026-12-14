const bearerSecurity = [{ bearerAuth: [] }];

const sessionIdParam = {
  name: 'sessionId',
  in: 'path',
  required: true,
  description: 'Định danh UUID của buổi học.',
  schema: { type: 'string', format: 'uuid' },
};

function jsonBody(ref) {
  return {
    required: true,
    content: { 'application/json': { schema: { $ref: `#/components/schemas/${ref}` } } },
  };
}

function jsonResponse(description, ref) {
  return {
    description,
    content: { 'application/json': { schema: { $ref: `#/components/schemas/${ref}` } } },
  };
}

function errorResponse(description, codes) {
  return {
    description,
    content: {
      'application/json': {
        schema: {
          type: 'object',
          required: ['message', 'code'],
          additionalProperties: false,
          properties: {
            message: { type: 'string' },
            code: { type: 'string', enum: codes },
          },
        },
      },
    },
  };
}

const schemas = {
  AttendanceStatus: {
    type: 'string',
    enum: ['PRESENT', 'ABSENT', 'EXCUSED'],
    description: 'Trạng thái điểm danh: PRESENT (Có mặt), ABSENT (Vắng), EXCUSED (Có phép).',
  },
  Lesson: {
    type: 'object',
    required: ['id', 'date', 'version'],
    additionalProperties: false,
    properties: {
      id: { type: 'string', format: 'uuid' },
      date: { type: 'string', format: 'date', example: '2025-09-10' },
      version: { type: 'integer', minimum: 0, example: 0 },
    },
  },
  SessionListResponse: {
    type: 'object',
    required: ['items'],
    additionalProperties: false,
    properties: {
      items: {
        type: 'array',
        items: { $ref: '#/components/schemas/Lesson' },
      },
    },
  },
  CreateSessionRequest: {
    type: 'object',
    required: ['date'],
    additionalProperties: false,
    properties: {
      date: {
        type: 'string',
        format: 'date',
        description: 'Ngày buổi học dạng YYYY-MM-DD nằm trong khoảng thời gian của lớp học phần.',
        example: '2025-09-10',
      },
    },
  },
  AttendanceRow: {
    type: 'object',
    required: ['enrollmentId', 'student', 'status'],
    additionalProperties: false,
    properties: {
      enrollmentId: { type: 'string', format: 'uuid' },
      student: { $ref: '#/components/schemas/Person' },
      status: {
        type: 'string',
        enum: ['PRESENT', 'ABSENT', 'EXCUSED'],
        nullable: true,
        description: 'Trạng thái điểm danh của sinh viên trong buổi học, hoặc null nếu chưa ghi nhận.',
      },
    },
  },
  SessionAttendanceResponse: {
    type: 'object',
    required: ['session', 'rows'],
    additionalProperties: false,
    properties: {
      session: { $ref: '#/components/schemas/Lesson' },
      rows: {
        type: 'array',
        items: { $ref: '#/components/schemas/AttendanceRow' },
        description: 'Danh sách sinh viên đang học (active) trong lớp, sắp theo mã sinh viên tăng dần.',
      },
    },
  },
  AttendanceEntry: {
    type: 'object',
    required: ['enrollmentId', 'status'],
    additionalProperties: false,
    properties: {
      enrollmentId: {
        type: 'string',
        format: 'uuid',
        description: 'UUID đăng ký học phần của sinh viên đang học trong lớp.',
      },
      status: { $ref: '#/components/schemas/AttendanceStatus' },
    },
  },
  SaveAttendanceRequest: {
    type: 'object',
    required: ['version', 'entries'],
    additionalProperties: false,
    properties: {
      version: {
        type: 'integer',
        minimum: 0,
        description: 'Phiên bản hiện tại của buổi học để chống ghi đè đồng thời.',
        example: 0,
      },
      entries: {
        type: 'array',
        minItems: 1,
        maxItems: 10000,
        items: { $ref: '#/components/schemas/AttendanceEntry' },
        description: 'Lô từ 1 đến 10000 bản ghi điểm danh, không trùng enrollmentId.',
      },
    },
  },
  MyAttendanceItem: {
    type: 'object',
    required: ['sessionId', 'date', 'status'],
    additionalProperties: false,
    properties: {
      sessionId: { type: 'string', format: 'uuid' },
      date: { type: 'string', format: 'date', example: '2025-09-10' },
      status: {
        type: 'string',
        enum: ['PRESENT', 'ABSENT', 'EXCUSED'],
        nullable: true,
        description: 'Trạng thái điểm danh của buổi học, hoặc null nếu chưa ghi nhận.',
      },
    },
  },
  MyAttendanceResponse: {
    type: 'object',
    required: ['present', 'absent', 'excused', 'unmarked', 'items'],
    additionalProperties: false,
    properties: {
      present: { type: 'integer', minimum: 0, description: 'Số buổi có mặt.' },
      absent: { type: 'integer', minimum: 0, description: 'Số buổi vắng.' },
      excused: { type: 'integer', minimum: 0, description: 'Số buổi vắng có phép.' },
      unmarked: { type: 'integer', minimum: 0, description: 'Số buổi chưa ghi nhận điểm danh.' },
      items: {
        type: 'array',
        items: { $ref: '#/components/schemas/MyAttendanceItem' },
        description: 'Danh sách tất cả các buổi học của lớp, sắp theo ngày tăng dần.',
      },
    },
  },
};

const paths = {
  '/api/classes/{id}/sessions': {
    get: {
      tags: ['Điểm danh'],
      summary: 'Danh sách buổi học của lớp (TEACHER)',
      description: 'Giảng viên phụ trách xem danh sách các buổi điểm danh của lớp học phần, sắp theo ngày tăng dần.',
      security: bearerSecurity,
      parameters: [{ $ref: '#/components/parameters/IdParam' }],
      responses: {
        200: jsonResponse('Danh sách buổi học của lớp.', 'SessionListResponse'),
        400: { $ref: '#/components/responses/ValidationError' },
        401: { $ref: '#/components/responses/UnauthenticatedError' },
        403: { $ref: '#/components/responses/ForbiddenError' },
        404: { $ref: '#/components/responses/NotFoundError' },
      },
    },
    post: {
      tags: ['Điểm danh'],
      summary: 'Tạo buổi điểm danh mới (TEACHER)',
      description: 'Giảng viên phụ trách tạo buổi học trong khoảng thời gian của lớp với version ban đầu bằng 0.',
      security: bearerSecurity,
      parameters: [{ $ref: '#/components/parameters/IdParam' }],
      requestBody: jsonBody('CreateSessionRequest'),
      responses: {
        201: jsonResponse('Buổi học vừa tạo.', 'Lesson'),
        400: { $ref: '#/components/responses/ValidationError' },
        401: { $ref: '#/components/responses/UnauthenticatedError' },
        403: { $ref: '#/components/responses/ForbiddenError' },
        404: { $ref: '#/components/responses/NotFoundError' },
        409: errorResponse('Lớp đã có buổi học trong ngày này hoặc xung đột cập nhật đồng thời.', ['SESSION_EXISTS', 'CONCURRENT_UPDATE']),
      },
    },
  },
  '/api/classes/{id}/sessions/{sessionId}/attendance': {
    get: {
      tags: ['Điểm danh'],
      summary: 'Bảng điểm danh của một buổi học (TEACHER)',
      description: 'Giảng viên phụ trách xem trạng thái điểm danh của các sinh viên đang học (active) trong buổi học. Giá trị status là null nếu chưa ghi nhận.',
      security: bearerSecurity,
      parameters: [{ $ref: '#/components/parameters/IdParam' }, sessionIdParam],
      responses: {
        200: jsonResponse('Bảng điểm danh của buổi học.', 'SessionAttendanceResponse'),
        400: { $ref: '#/components/responses/ValidationError' },
        401: { $ref: '#/components/responses/UnauthenticatedError' },
        403: { $ref: '#/components/responses/ForbiddenError' },
        404: { $ref: '#/components/responses/NotFoundError' },
      },
    },
    put: {
      tags: ['Điểm danh'],
      summary: 'Lưu điểm danh theo lô cho buổi học (TEACHER)',
      description: 'Cập nhật nguyên tử các bản ghi điểm danh gửi lên, giữ nguyên các sinh viên vắng mặt trong payload và tăng version buổi học một lần.',
      security: bearerSecurity,
      parameters: [{ $ref: '#/components/parameters/IdParam' }, sessionIdParam],
      requestBody: jsonBody('SaveAttendanceRequest'),
      responses: {
        200: jsonResponse('Bảng điểm danh sau khi lưu.', 'SessionAttendanceResponse'),
        400: { $ref: '#/components/responses/ValidationError' },
        401: { $ref: '#/components/responses/UnauthenticatedError' },
        403: { $ref: '#/components/responses/ForbiddenError' },
        404: { $ref: '#/components/responses/NotFoundError' },
        409: errorResponse('Phiên bản buổi học đã cũ, có sinh viên không còn học trong lớp hoặc xung đột đồng thời.', ['STALE_VERSION', 'INVALID_ENROLLMENT', 'CONCURRENT_UPDATE']),
      },
    },
  },
  '/api/classes/{id}/my-attendance': {
    get: {
      tags: ['Điểm danh'],
      summary: 'Lịch sử điểm danh của bản thân trong lớp (STUDENT)',
      description: 'Sinh viên đang học trong lớp xem bốn bộ đếm chuyên cần và danh sách tất cả các buổi học của lớp. Giá trị status là null nếu chưa ghi nhận.',
      security: bearerSecurity,
      parameters: [{ $ref: '#/components/parameters/IdParam' }],
      responses: {
        200: jsonResponse('Tổng hợp và lịch sử điểm danh cá nhân.', 'MyAttendanceResponse'),
        400: { $ref: '#/components/responses/ValidationError' },
        401: { $ref: '#/components/responses/UnauthenticatedError' },
        403: { $ref: '#/components/responses/ForbiddenError' },
        404: { $ref: '#/components/responses/NotFoundError' },
      },
    },
  },
};

module.exports = { paths, schemas };
