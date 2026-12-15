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
  Slot: {
    type: 'object',
    required: ['weekday', 'start', 'end'],
    additionalProperties: false,
    properties: {
      weekday: { type: 'integer', minimum: 1, maximum: 7, description: 'Thứ trong tuần (1 = Thứ hai, 7 = Chủ nhật).', example: 2 },
      start: { type: 'string', pattern: '^([01]\\d|2[0-3]):[0-5]\\d$', example: '07:30' },
      end: { type: 'string', pattern: '^(([01]\\d|2[0-3]):[0-5]\\d|24:00)$', example: '09:30' },
    },
  },
  ScheduleConflict: {
    type: 'object',
    nullable: true,
    required: ['classId', 'code', 'weekday', 'start', 'end'],
    additionalProperties: false,
    description: 'Lớp đang học đầu tiên theo mã bị trùng lịch với lớp này, hoặc null nếu không trùng.',
    properties: {
      classId: { type: 'string', format: 'uuid' },
      code: { type: 'string', example: 'INT2204-01' },
      weekday: { type: 'integer', minimum: 1, maximum: 7 },
      start: { type: 'string', pattern: '^([01]\\d|2[0-3]):[0-5]\\d$' },
      end: { type: 'string', pattern: '^(([01]\\d|2[0-3]):[0-5]\\d|24:00)$' },
    },
  },
  ClassInput: {
    type: 'object',
    required: ['code', 'name', 'semester', 'academicYear', 'startsOn', 'endsOn', 'credits', 'capacity', 'slots'],
    additionalProperties: false,
    properties: {
      departmentId: { type: 'string', format: 'uuid' },
      code: { type: 'string', pattern: '^[A-Za-z0-9._-]{1,32}$', example: 'INT2204-01' },
      name: { type: 'string', minLength: 1, maxLength: 150, example: 'Lập trình hướng đối tượng' },
      semester: { type: 'string', minLength: 1, maxLength: 30, example: 'HK1' },
      academicYear: { type: 'string', pattern: '^\\d{4}-\\d{4}$', example: '2025-2026' },
      startsOn: { type: 'string', format: 'date', example: '2025-09-01' },
      endsOn: { type: 'string', format: 'date', example: '2025-12-20' },
      credits: { type: 'integer', minimum: 1, maximum: 10000, example: 3 },
      capacity: { type: 'integer', minimum: 1, maximum: 10000, example: 60 },
      slots: {
        type: 'array',
        minItems: 1,
        maxItems: 50,
        items: { $ref: '#/components/schemas/Slot' },
      },
    },
  },
  Class: {
    type: 'object',
    required: [
      'id',
      'code',
      'name',
      'semester',
      'academicYear',
      'startsOn',
      'endsOn',
      'credits',
      'capacity',
      'slots',
      'isOpen',
      'teacher',
      'enrolledCount',
    ],
    additionalProperties: false,
    description: 'Với STUDENT có thêm enrolled và conflict; với TEACHER/ADMIN có thêm publicationState.',
    properties: {
      id: { type: 'string', format: 'uuid' },
      code: { type: 'string', example: 'INT2204-01' },
      name: { type: 'string', example: 'Lập trình hướng đối tượng' },
      semester: { type: 'string', example: 'HK1' },
      academicYear: { type: 'string', example: '2025-2026' },
      startsOn: { type: 'string', format: 'date', example: '2025-09-01' },
      endsOn: { type: 'string', format: 'date', example: '2025-12-20' },
      credits: { type: 'integer', minimum: 1, maximum: 10000, example: 3 },
      capacity: { type: 'integer', minimum: 1, maximum: 10000, example: 60 },
      slots: { type: 'array', items: { $ref: '#/components/schemas/Slot' } },
      isOpen: { type: 'boolean', example: true },
      teacher: { $ref: '#/components/schemas/Person' },
      department: { $ref: '#/components/schemas/CourseDepartment' },
      enrolledCount: { type: 'integer', minimum: 0, example: 25 },
      enrolled: { type: 'boolean', description: 'Chỉ trả về cho STUDENT.' },
      conflict: { $ref: '#/components/schemas/ScheduleConflict' },
      publicationState: { $ref: '#/components/schemas/PublicationState' },
    },
  },
  ClassListResponse: {
    type: 'object',
    required: ['items', 'terms'],
    additionalProperties: false,
    properties: {
      items: { type: 'array', items: { $ref: '#/components/schemas/Class' } },
      terms: { type: 'array', items: { $ref: '#/components/schemas/Term' } },
    },
  },
  RegistrationRequest: {
    type: 'object',
    required: ['isOpen'],
    additionalProperties: false,
    properties: {
      isOpen: { type: 'boolean', description: 'true để mở đăng ký, false để đóng đăng ký.' },
    },
  },
  EnrollmentResponse: {
    type: 'object',
    required: ['enrollmentId', 'class'],
    additionalProperties: false,
    properties: {
      enrollmentId: { type: 'string', format: 'uuid' },
      class: { $ref: '#/components/schemas/Class' },
    },
  },
  Member: {
    type: 'object',
    required: ['enrollmentId', 'student', 'joinedAt', 'withdrawnAt'],
    additionalProperties: false,
    properties: {
      enrollmentId: { type: 'string', format: 'uuid' },
      student: { $ref: '#/components/schemas/Person' },
      joinedAt: { type: 'string', format: 'date-time' },
      withdrawnAt: { type: 'string', format: 'date-time', nullable: true, description: 'Thời điểm rút lớp (ISO 8601 UTC) hoặc null nếu đang học.' },
    },
  },
  StudentListResponse: {
    type: 'object',
    required: ['items', 'enrolledCount'],
    additionalProperties: false,
    properties: {
      items: { type: 'array', items: { $ref: '#/components/schemas/Member' } },
      enrolledCount: { type: 'integer', minimum: 0, description: 'Số lượng sinh viên đang học (active).' },
    },
  },
};

const paths = {
  '/api/classes': {
    get: {
      tags: ['Lớp học phần'],
      summary: 'Danh sách lớp học phần',
      description: 'STUDENT xem danh mục hoặc lớp đang học (mine=true), TEACHER chỉ xem lớp phụ trách, ADMIN xem toàn bộ. Trả kèm terms trong phạm vi trước khi lọc.',
      security: bearerSecurity,
      parameters: [
        {
          name: 'q',
          in: 'query',
          required: false,
          description: 'Tìm theo mã hoặc tên lớp không phân biệt hoa thường.',
          schema: { type: 'string', maxLength: 100 },
        },
        { $ref: '#/components/parameters/SemesterQuery' },
        { $ref: '#/components/parameters/AcademicYearQuery' },
        {
          name: 'isOpen',
          in: 'query',
          required: false,
          description: 'Lọc theo trạng thái mở đăng ký (true hoặc false).',
          schema: { type: 'string', enum: ['true', 'false'] },
        },
        {
          name: 'mine',
          in: 'query',
          required: false,
          description: 'Chỉ dành cho STUDENT: true để chỉ lấy các lớp đang học.',
          schema: { type: 'string', enum: ['true', 'false'] },
        },
      ],
      responses: {
        200: jsonResponse('Danh sách lớp và các học kỳ trong phạm vi.', 'ClassListResponse'),
        400: { $ref: '#/components/responses/ValidationError' },
        401: { $ref: '#/components/responses/UnauthenticatedError' },
        403: { $ref: '#/components/responses/ForbiddenError' },
      },
    },
    post: {
      tags: ['Lớp học phần'],
      summary: 'Tạo lớp học phần mới (TEACHER)',
      description: 'Giảng viên tạo lớp mới do chính mình phụ trách với trạng thái mặc định isOpen=false.',
      security: bearerSecurity,
      requestBody: jsonBody('ClassInput'),
      responses: {
        201: jsonResponse('Lớp học phần vừa tạo.', 'Class'),
        400: { $ref: '#/components/responses/ValidationError' },
        401: { $ref: '#/components/responses/UnauthenticatedError' },
        403: { $ref: '#/components/responses/ForbiddenError' },
        409: errorResponse('Mã lớp đã tồn tại hoặc xung đột cập nhật.', ['CLASS_CODE_TAKEN', 'CONCURRENT_UPDATE']),
      },
    },
  },
  '/api/classes/{id}': {
    get: {
      tags: ['Lớp học phần'],
      summary: 'Chi tiết lớp học phần',
      description: 'Cho phép STUDENT đang học lớp, TEACHER phụ trách hoặc ADMIN.',
      security: bearerSecurity,
      parameters: [{ $ref: '#/components/parameters/IdParam' }],
      responses: {
        200: jsonResponse('Thông tin chi tiết lớp học phần.', 'Class'),
        400: { $ref: '#/components/responses/ValidationError' },
        401: { $ref: '#/components/responses/UnauthenticatedError' },
        403: { $ref: '#/components/responses/ForbiddenError' },
        404: { $ref: '#/components/responses/NotFoundError' },
      },
    },
  },
  '/api/classes/{id}/registration': {
    put: {
      tags: ['Lớp học phần'],
      summary: 'Mở hoặc đóng đăng ký lớp (TEACHER)',
      description: 'Đặt trạng thái mở/đóng đăng ký của lớp học phần theo kiểu idempotent.',
      security: bearerSecurity,
      parameters: [{ $ref: '#/components/parameters/IdParam' }],
      requestBody: jsonBody('RegistrationRequest'),
      responses: {
        200: jsonResponse('Lớp học phần sau khi cập nhật trạng thái đăng ký.', 'Class'),
        400: { $ref: '#/components/responses/ValidationError' },
        401: { $ref: '#/components/responses/UnauthenticatedError' },
        403: { $ref: '#/components/responses/ForbiddenError' },
        404: { $ref: '#/components/responses/NotFoundError' },
        409: { $ref: '#/components/responses/ConcurrentUpdateError' },
      },
    },
  },
  '/api/classes/{id}/enrollment': {
    post: {
      tags: ['Đăng ký học phần'],
      summary: 'Đăng ký hoặc phục hồi lớp học phần (STUDENT)',
      description: 'Sinh viên tự đăng ký lớp đang mở, còn chỗ và không trùng lịch. Không nhận body.',
      security: bearerSecurity,
      parameters: [{ $ref: '#/components/parameters/IdParam' }],
      responses: {
        201: jsonResponse('Đăng ký hoặc phục hồi đăng ký thành công.', 'EnrollmentResponse'),
        400: { $ref: '#/components/responses/ValidationError' },
        401: { $ref: '#/components/responses/UnauthenticatedError' },
        403: { $ref: '#/components/responses/ForbiddenError' },
        404: { $ref: '#/components/responses/NotFoundError' },
        409: errorResponse('Không thể đăng ký do điều kiện nghiệp vụ hoặc tranh chấp đồng thời.', ['CLASS_CLOSED', 'ALREADY_ENROLLED', 'CLASS_FULL', 'SCHEDULE_CONFLICT', 'CONCURRENT_UPDATE']),
      },
    },
    delete: {
      tags: ['Đăng ký học phần'],
      summary: 'Rút khỏi lớp học phần (STUDENT)',
      description: 'Sinh viên rút lớp khi lớp còn mở đăng ký. Dữ liệu lịch sử được bảo lưu. Không nhận body.',
      security: bearerSecurity,
      parameters: [{ $ref: '#/components/parameters/IdParam' }],
      responses: {
        200: jsonResponse('Rút lớp thành công.', 'EnrollmentResponse'),
        400: { $ref: '#/components/responses/ValidationError' },
        401: { $ref: '#/components/responses/UnauthenticatedError' },
        403: { $ref: '#/components/responses/ForbiddenError' },
        404: { $ref: '#/components/responses/NotFoundError' },
        409: errorResponse('Lớp đã đóng, chưa đăng ký lớp hoặc xung đột đồng thời.', ['CLASS_CLOSED', 'NOT_ENROLLED', 'CONCURRENT_UPDATE']),
      },
    },
  },
  '/api/classes/{id}/students': {
    get: {
      tags: ['Lớp học phần'],
      summary: 'Danh sách sinh viên trong lớp (TEACHER)',
      description: 'Trả về cả sinh viên đang học và đã rút được bảo lưu (active xếp trước), kèm sĩ số active.',
      security: bearerSecurity,
      parameters: [{ $ref: '#/components/parameters/IdParam' }],
      responses: {
        200: jsonResponse('Danh sách thành viên lớp học phần.', 'StudentListResponse'),
        400: { $ref: '#/components/responses/ValidationError' },
        401: { $ref: '#/components/responses/UnauthenticatedError' },
        403: { $ref: '#/components/responses/ForbiddenError' },
        404: { $ref: '#/components/responses/NotFoundError' },
      },
    },
  },
};

module.exports = { paths, schemas };
