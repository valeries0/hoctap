const bearerSecurity = [{ bearerAuth: [] }];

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
  GradeComponent: {
    type: 'object',
    required: ['id', 'name', 'weight', 'position'],
    additionalProperties: false,
    properties: {
      id: { type: 'string', format: 'uuid' },
      name: { type: 'string', minLength: 1, maxLength: 80, example: 'Giữa kỳ' },
      weight: {
        type: 'number',
        minimum: 0,
        exclusiveMinimum: true,
        maximum: 100,
        description: 'Trọng số phần trăm (tối đa 2 chữ số thập phân).',
        example: 30,
      },
      position: { type: 'integer', minimum: 0, example: 0 },
    },
  },
  GradeDetail: {
    type: 'object',
    required: ['componentId', 'name', 'weight', 'value'],
    additionalProperties: false,
    properties: {
      componentId: { type: 'string', format: 'uuid' },
      name: { type: 'string', example: 'Giữa kỳ' },
      weight: { type: 'number', minimum: 0, maximum: 100, example: 30 },
      value: {
        type: 'number',
        minimum: 0,
        maximum: 10,
        nullable: true,
        description: 'Điểm thành phần (tối đa 2 chữ số thập phân) hoặc null nếu chưa nhập.',
        example: 8.5,
      },
    },
  },
  GradeRow: {
    type: 'object',
    required: ['enrollmentId', 'student', 'details', 'finalScore', 'passed'],
    additionalProperties: false,
    properties: {
      enrollmentId: { type: 'string', format: 'uuid' },
      student: { $ref: '#/components/schemas/Person' },
      details: {
        type: 'array',
        items: { $ref: '#/components/schemas/GradeDetail' },
      },
      finalScore: {
        type: 'number',
        minimum: 0,
        maximum: 10,
        nullable: true,
        description: 'Điểm tổng kết làm tròn half-up 1 chữ số thập phân, hoặc null nếu thiếu thành phần điểm.',
        example: 8.2,
      },
      passed: {
        type: 'boolean',
        nullable: true,
        description: 'true khi điểm tổng kết >= 5.0, false khi < 5.0, hoặc null khi chưa có điểm tổng kết.',
      },
    },
  },
  Gradebook: {
    type: 'object',
    required: ['version', 'publicationState', 'publishedAt', 'scheduledAt', 'components', 'rows'],
    additionalProperties: false,
    properties: {
      version: {
        type: 'integer',
        minimum: 0,
        description: 'Phiên bản bảng điểm hiện tại của lớp học phần (CourseClass.gradeVersion).',
        example: 2,
      },
      publicationState: { $ref: '#/components/schemas/PublicationState' },
      publishedAt: {
        type: 'string',
        format: 'date-time',
        nullable: true,
        description: 'Thời điểm công bố gần nhất (ISO 8601 UTC) hoặc null nếu chưa công bố.',
      },
      scheduledAt: {
        type: 'string',
        format: 'date-time',
        nullable: true,
        description: 'Thời điểm hẹn lịch tự động công bố bảng điểm (ISO 8601 UTC) hoặc null nếu chưa đặt lịch.',
      },
      components: {
        type: 'array',
        items: { $ref: '#/components/schemas/GradeComponent' },
      },
      rows: {
        type: 'array',
        items: { $ref: '#/components/schemas/GradeRow' },
        description: 'Danh sách sinh viên đang học (active) kèm điểm thành phần và tổng kết.',
      },
    },
  },
  GradeComponentInput: {
    type: 'object',
    required: ['name', 'weight'],
    additionalProperties: false,
    properties: {
      id: {
        type: 'string',
        format: 'uuid',
        description: 'UUID thành phần hiện có cần giữ lại; bỏ trống để tạo thành phần mới.',
      },
      name: { type: 'string', minLength: 1, maxLength: 80, example: 'Cuối kỳ' },
      weight: {
        type: 'number',
        minimum: 0,
        exclusiveMinimum: true,
        maximum: 100,
        description: 'Trọng số > 0 và <= 100, tối đa 2 chữ số thập phân. Tổng phải đúng bằng 100.',
        example: 70,
      },
    },
  },
  SaveComponentsRequest: {
    type: 'object',
    required: ['version', 'components'],
    additionalProperties: false,
    properties: {
      version: {
        type: 'integer',
        minimum: 0,
        description: 'Phiên bản bảng điểm hiện tại để kiểm tra cập nhật đồng thời.',
        example: 0,
      },
      components: {
        type: 'array',
        minItems: 1,
        maxItems: 50,
        items: { $ref: '#/components/schemas/GradeComponentInput' },
        description: 'Danh sách 1–50 thành phần điểm, tên duy nhất không phân biệt hoa thường, tổng trọng số đúng bằng 100%.',
      },
    },
  },
  ScoreEntry: {
    type: 'object',
    required: ['enrollmentId', 'componentId', 'value'],
    additionalProperties: false,
    properties: {
      enrollmentId: { type: 'string', format: 'uuid' },
      componentId: { type: 'string', format: 'uuid' },
      value: {
        type: 'number',
        minimum: 0,
        maximum: 10,
        nullable: true,
        description: 'Điểm từ 0 đến 10 (tối đa 2 chữ số thập phân), hoặc null để xóa ô điểm.',
      },
    },
  },
  SaveScoresRequest: {
    type: 'object',
    required: ['version', 'entries'],
    additionalProperties: false,
    properties: {
      version: {
        type: 'integer',
        minimum: 0,
        description: 'Phiên bản bảng điểm hiện tại để kiểm tra cập nhật đồng thời.',
        example: 1,
      },
      entries: {
        type: 'array',
        minItems: 1,
        maxItems: 10000,
        items: { $ref: '#/components/schemas/ScoreEntry' },
        description: 'Lô 1–10000 cặp (enrollmentId, componentId) duy nhất.',
      },
    },
  },
  PublishGradesRequest: {
    type: 'object',
    required: ['version'],
    additionalProperties: false,
    properties: {
      version: {
        type: 'integer',
        minimum: 0,
        description: 'Phiên bản bảng điểm cần công bố.',
        example: 2,
      },
    },
  },
  SchedulePublicationRequest: {
    type: 'object',
    required: ['version', 'scheduledAt'],
    additionalProperties: false,
    properties: {
      version: {
        type: 'integer',
        minimum: 0,
        description: 'Phiên bản bảng điểm hiện tại để kiểm tra cập nhật đồng thời.',
        example: 2,
      },
      scheduledAt: {
        type: 'string',
        format: 'date-time',
        nullable: true,
        description: 'Thời điểm hẹn tự động công bố bảng điểm (ISO 8601 date-time) hoặc null để hủy lịch hiện tại.',
      },
    },
  },
  PublicationScheduleResponse: {
    type: 'object',
    required: ['scheduledAt'],
    additionalProperties: false,
    properties: {
      scheduledAt: {
        type: 'string',
        format: 'date-time',
        nullable: true,
        description: 'Thời điểm hẹn tự động công bố sau khi cập nhật (ISO 8601 UTC) hoặc null nếu đã hủy lịch.',
      },
    },
  },
  PublicationSummary: {
    type: 'object',
    required: ['id', 'version', 'publishedAt', 'recipientCount'],
    additionalProperties: false,
    properties: {
      id: { type: 'string', format: 'uuid' },
      version: { type: 'integer', minimum: 0, example: 2 },
      publishedAt: { type: 'string', format: 'date-time' },
      recipientCount: { type: 'integer', minimum: 0, example: 35 },
    },
  },
  StudentPublishedResult: {
    type: 'object',
    nullable: true,
    required: ['version', 'publishedAt', 'details', 'finalScore', 'passed'],
    additionalProperties: false,
    description: 'Bản chụp kết quả đã công bố gần nhất của sinh viên, hoặc null nếu chưa có.',
    properties: {
      version: { type: 'integer', minimum: 0, example: 2 },
      publishedAt: { type: 'string', format: 'date-time' },
      details: {
        type: 'array',
        items: { $ref: '#/components/schemas/GradeDetail' },
      },
      finalScore: {
        type: 'number',
        minimum: 0,
        maximum: 10,
        nullable: true,
        example: 8.2,
      },
      passed: {
        type: 'boolean',
        nullable: true,
      },
    },
  },
  StudentResultResponse: {
    type: 'object',
    required: ['publication'],
    additionalProperties: false,
    properties: {
      publication: { $ref: '#/components/schemas/StudentPublishedResult' },
    },
  },
  NotificationKind: {
    type: 'string',
    enum: ['PUBLISHED', 'REPUBLISHED'],
    description: 'Loại thông báo công bố bảng điểm.',
  },
  NotificationItem: {
    type: 'object',
    required: [
      'id',
      'classId',
      'classCode',
      'className',
      'version',
      'kind',
      'createdAt',
      'readAt',
      'canOpen',
    ],
    additionalProperties: false,
    properties: {
      id: { type: 'string', format: 'uuid' },
      classId: { type: 'string', format: 'uuid' },
      classCode: { type: 'string', example: 'INT2204-01' },
      className: { type: 'string', example: 'Lập trình hướng đối tượng' },
      version: { type: 'integer', minimum: 0, example: 2 },
      kind: { $ref: '#/components/schemas/NotificationKind' },
      createdAt: { type: 'string', format: 'date-time' },
      readAt: {
        type: 'string',
        format: 'date-time',
        nullable: true,
        description: 'Thời điểm đánh dấu đã đọc (ISO 8601 UTC) hoặc null nếu chưa đọc.',
      },
      canOpen: {
        type: 'boolean',
        description: 'true khi người nhận là sinh viên đang học (active) lớp học phần.',
      },
    },
  },
  FeedbackNotice: {
    type: 'object',
    required: ['id', 'feedbackId', 'type', 'title', 'createdAt', 'readAt'],
    properties: {
      id: { type: 'string', format: 'uuid' }, feedbackId: { type: 'string', format: 'uuid' },
      type: { type: 'string', enum: ['FEEDBACK', 'REPLY'] }, title: { type: 'string' },
      createdAt: { type: 'string', format: 'date-time' },
      readAt: { type: 'string', format: 'date-time', nullable: true },
    },
  },
  NotificationListResponse: {
    type: 'object',
    required: ['unreadCount', 'items'],
    additionalProperties: false,
    properties: {
      unreadCount: { type: 'integer', minimum: 0, example: 2 },
      items: {
        type: 'array',
        items: { oneOf: [{ $ref: '#/components/schemas/NotificationItem' }, { $ref: '#/components/schemas/FeedbackNotice' }, { $ref: '#/components/schemas/LearningNotice' }] },
      },
    },
  },
  NotificationReadResponse: {
    type: 'object',
    required: ['id', 'readAt'],
    additionalProperties: false,
    properties: {
      id: { type: 'string', format: 'uuid' },
      readAt: { type: 'string', format: 'date-time' },
    },
  },
};

const paths = {
  '/api/classes/{id}/grades': {
    get: {
      tags: ['Bảng điểm'],
      summary: 'Xem bảng điểm hiện hành của lớp (TEACHER)',
      description: 'Giảng viên phụ trách đọc cấu hình thành phần, phiên bản, trạng thái công bố và bảng điểm của sinh viên đang học.',
      security: bearerSecurity,
      parameters: [{ $ref: '#/components/parameters/IdParam' }],
      responses: {
        200: jsonResponse('Bảng điểm hiện hành của lớp học phần.', 'Gradebook'),
        400: { $ref: '#/components/responses/ValidationError' },
        401: { $ref: '#/components/responses/UnauthenticatedError' },
        403: { $ref: '#/components/responses/ForbiddenError' },
        404: { $ref: '#/components/responses/NotFoundError' },
      },
    },
  },
  '/api/classes/{id}/components': {
    put: {
      tags: ['Bảng điểm'],
      summary: 'Cấu hình thành phần điểm và trọng số (TEACHER)',
      description: 'Cập nhật toàn bộ danh sách 1–50 thành phần điểm với tổng trọng số đúng bằng 100%. Giữ ID cũ, tạo ID mới nếu thiếu và chặn xóa thành phần đã có điểm.',
      security: bearerSecurity,
      parameters: [{ $ref: '#/components/parameters/IdParam' }],
      requestBody: jsonBody('SaveComponentsRequest'),
      responses: {
        200: jsonResponse('Bảng điểm sau khi cập nhật cấu hình thành phần.', 'Gradebook'),
        400: errorResponse('Dữ liệu đầu vào không hợp lệ hoặc tổng trọng số khác 100%.', ['VALIDATION', 'WEIGHT_TOTAL']),
        401: { $ref: '#/components/responses/UnauthenticatedError' },
        403: { $ref: '#/components/responses/ForbiddenError' },
        404: { $ref: '#/components/responses/NotFoundError' },
        409: errorResponse('Thành phần điểm đang có dữ liệu, phiên bản bảng điểm đã cũ hoặc xung đột đồng thời.', ['COMPONENT_IN_USE', 'STALE_VERSION', 'CONCURRENT_UPDATE']),
      },
    },
  },
  '/api/classes/{id}/scores': {
    put: {
      tags: ['Bảng điểm'],
      summary: 'Nhập hoặc xóa điểm theo lô (TEACHER)',
      description: 'Lưu nguyên tử lô 1–10000 điểm thành phần (0–10 tối đa 2 chữ số thập phân hoặc null để xóa ô) và tăng version bảng điểm một lần khi có thay đổi.',
      security: bearerSecurity,
      parameters: [{ $ref: '#/components/parameters/IdParam' }],
      requestBody: jsonBody('SaveScoresRequest'),
      responses: {
        200: jsonResponse('Bảng điểm sau khi lưu điểm.', 'Gradebook'),
        400: { $ref: '#/components/responses/ValidationError' },
        401: { $ref: '#/components/responses/UnauthenticatedError' },
        403: { $ref: '#/components/responses/ForbiddenError' },
        404: { $ref: '#/components/responses/NotFoundError' },
        409: errorResponse('Phiên bản bảng điểm đã cũ, sinh viên/thành phần không thuộc lớp hoặc xung đột đồng thời.', ['STALE_VERSION', 'INVALID_ENROLLMENT', 'INVALID_COMPONENT', 'CONCURRENT_UPDATE']),
      },
    },
  },
  '/api/classes/{id}/publications': {
    post: {
      tags: ['Bảng điểm'],
      summary: 'Công bố hoặc công bố lại bảng điểm (TEACHER)',
      description: 'Tạo bản chụp kết quả bất biến cho sinh viên đang học và gửi thông báo sau commit. Gửi lại đúng phiên bản vừa công bố trả về 200 cùng bản đã có.',
      security: bearerSecurity,
      parameters: [{ $ref: '#/components/parameters/IdParam' }],
      requestBody: jsonBody('PublishGradesRequest'),
      responses: {
        200: jsonResponse('Phiên bản này đã được công bố trước đó; trả về thông tin bản công bố hiện có.', 'PublicationSummary'),
        201: jsonResponse('Công bố bảng điểm thành công.', 'PublicationSummary'),
        400: { $ref: '#/components/responses/ValidationError' },
        401: { $ref: '#/components/responses/UnauthenticatedError' },
        403: { $ref: '#/components/responses/ForbiddenError' },
        404: { $ref: '#/components/responses/NotFoundError' },
        409: errorResponse('Phiên bản đã cũ, chưa có cấu hình điểm, lớp chưa có sinh viên hoặc xung đột đồng thời.', ['STALE_VERSION', 'NO_COMPONENTS', 'EMPTY_CLASS', 'CONCURRENT_UPDATE']),
      },
    },
  },
  '/api/classes/{id}/publication-schedule': {
    put: {
      tags: ['Bảng điểm'],
      summary: 'Đặt, cập nhật hoặc hủy lịch tự động công bố bảng điểm (TEACHER)',
      description: 'Giảng viên phụ trách đặt hoặc ghi đè thời điểm tự động công bố bảng điểm đã lưu, hoặc gửi scheduledAt là null để hủy lịch hiện tại.',
      security: bearerSecurity,
      parameters: [{ $ref: '#/components/parameters/IdParam' }],
      requestBody: jsonBody('SchedulePublicationRequest'),
      responses: {
        200: jsonResponse('Trạng thái lịch công bố bảng điểm sau khi cập nhật.', 'PublicationScheduleResponse'),
        400: { $ref: '#/components/responses/ValidationError' },
        401: { $ref: '#/components/responses/UnauthenticatedError' },
        403: { $ref: '#/components/responses/ForbiddenError' },
        404: { $ref: '#/components/responses/NotFoundError' },
        409: errorResponse('Phiên bản bảng điểm đã cũ, chưa có cấu hình điểm hoặc lớp chưa có sinh viên.', ['STALE_VERSION', 'NO_COMPONENTS', 'EMPTY_CLASS']),
      },
    },
  },
  '/api/classes/{id}/results': {
    get: {
      tags: ['Bảng điểm'],
      summary: 'Xem kết quả đã công bố của bản thân (STUDENT)',
      description: 'Sinh viên đang học trong lớp xem bản công bố gần nhất của chính mình. Không trả điểm nháp hay dữ liệu sinh viên khác.',
      security: bearerSecurity,
      parameters: [{ $ref: '#/components/parameters/IdParam' }],
      responses: {
        200: jsonResponse('Kết quả đã công bố gần nhất của sinh viên hoặc null nếu chưa có.', 'StudentResultResponse'),
        400: { $ref: '#/components/responses/ValidationError' },
        401: { $ref: '#/components/responses/UnauthenticatedError' },
        403: { $ref: '#/components/responses/ForbiddenError' },
        404: { $ref: '#/components/responses/NotFoundError' },
      },
    },
  },
  '/api/notifications': {
    get: {
      tags: ['Thông báo'],
      summary: 'Danh sách thông báo của bản thân',
      description: 'Trả về số thông báo chưa đọc và danh sách thông báo điểm, phản hồi, tài liệu và lớp hành chính của tài khoản đang đăng nhập, mới nhất trước, không chứa điểm số.',
      security: bearerSecurity,
      responses: {
        200: jsonResponse('Danh sách thông báo cá nhân.', 'NotificationListResponse'),
        400: { $ref: '#/components/responses/ValidationError' },
        401: { $ref: '#/components/responses/UnauthenticatedError' },
      },
    },
  },
  '/api/notifications/{id}/read': {
    put: {
      tags: ['Thông báo'],
      summary: 'Đánh dấu thông báo đã đọc',
      description: 'Đánh dấu đã đọc theo kiểu idempotent, giữ nguyên thời điểm đọc đầu tiên. Không nhận body.',
      security: bearerSecurity,
      parameters: [{ $ref: '#/components/parameters/IdParam' }],
      responses: {
        200: jsonResponse('Thông báo sau khi đánh dấu đã đọc.', 'NotificationReadResponse'),
        400: { $ref: '#/components/responses/ValidationError' },
        401: { $ref: '#/components/responses/UnauthenticatedError' },
        404: { $ref: '#/components/responses/NotFoundError' },
      },
    },
  },
};

module.exports = { paths, schemas };
