const bearerSecurity = [{ bearerAuth: [] }];

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function jsonResponse(description, ref) {
  return {
    description,
    content: { 'application/json': { schema: { $ref: `#/components/schemas/${ref}` } } },
  };
}

const weekStartParam = {
  name: 'weekStart',
  in: 'query',
  required: false,
  description: 'Ngày bắt đầu tuần dạng YYYY-MM-DD (bắt buộc là thứ hai). Nếu bỏ trống sẽ lấy thứ hai tuần hiện tại theo giờ Việt Nam.',
  schema: { type: 'string', format: 'date', example: '2025-09-01' },
};

const schemas = {
  AttendanceCounts: {
    type: 'object',
    required: ['present', 'absent', 'excused'],
    additionalProperties: false,
    properties: {
      present: { type: 'integer', minimum: 0, description: 'Số lượt có mặt của sinh viên đang học.', example: 28 },
      absent: { type: 'integer', minimum: 0, description: 'Số lượt vắng của sinh viên đang học.', example: 2 },
      excused: { type: 'integer', minimum: 0, description: 'Số lượt vắng có phép của sinh viên đang học.', example: 1 },
    },
  },
  Stats: {
    type: 'object',
    required: [
      'enrolledCount',
      'missingCount',
      'completedCount',
      'passedCount',
      'failedCount',
      'average',
      'passRate',
      'histogram',
      'attendance',
    ],
    additionalProperties: false,
    properties: {
      enrolledCount: { type: 'integer', minimum: 0, description: 'Tổng số lượt học đang hoạt động (active).', example: 30 },
      missingCount: { type: 'integer', minimum: 0, description: 'Số lượt học chưa đủ điểm tổng kết.', example: 2 },
      completedCount: { type: 'integer', minimum: 0, description: 'Số lượt học đã đủ điểm tổng kết.', example: 28 },
      passedCount: { type: 'integer', minimum: 0, description: 'Số lượt học đạt (>= 5.0).', example: 24 },
      failedCount: { type: 'integer', minimum: 0, description: 'Số lượt học chưa đạt (< 5.0).', example: 4 },
      average: {
        type: 'number',
        minimum: 0,
        maximum: 10,
        nullable: true,
        description: 'Điểm trung bình làm tròn 1 chữ số thập phân, hoặc null nếu chưa có sinh viên đủ điểm.',
        example: 7.4,
      },
      passRate: {
        type: 'number',
        minimum: 0,
        maximum: 100,
        nullable: true,
        description: 'Tỷ lệ đạt (%) làm tròn 1 chữ số thập phân, hoặc null nếu chưa có sinh viên đủ điểm.',
        example: 85.7,
      },
      histogram: {
        type: 'array',
        minItems: 11,
        maxItems: 11,
        items: { type: 'integer', minimum: 0 },
        description: 'Phổ điểm gồm 11 nhóm theo phần nguyên điểm tổng kết từ 0 đến 10 ([0,1), ..., [9,10), đúng 10).',
        example: [0, 0, 1, 1, 2, 4, 5, 6, 5, 3, 1],
      },
      attendance: { $ref: '#/components/schemas/AttendanceCounts' },
    },
  },
  ClassStatsResponse: {
    type: 'object',
    required: ['stats', 'rows'],
    additionalProperties: false,
    properties: {
      stats: { $ref: '#/components/schemas/Stats' },
      rows: {
        type: 'array',
        items: { $ref: '#/components/schemas/GradeRow' },
        description: 'Danh sách điểm hiện hành của các sinh viên đang học trong lớp.',
      },
    },
  },
  TimetableItem: {
    type: 'object',
    required: ['classId', 'code', 'name', 'academicYear', 'semester', 'date', 'weekday', 'start', 'end'],
    additionalProperties: false,
    properties: {
      classId: { type: 'string', format: 'uuid' },
      code: { type: 'string', example: 'INT2204-01' },
      name: { type: 'string', example: 'Lập trình hướng đối tượng' },
      academicYear: { type: 'string', pattern: '^\\d{4}-\\d{4}$', example: '2025-2026' },
      semester: { type: 'string', minLength: 1, maxLength: 30, example: 'HK1' },
      date: { type: 'string', format: 'date', example: '2025-09-02' },
      weekday: { type: 'integer', minimum: 1, maximum: 7, description: 'Thứ trong tuần (1 = Thứ hai, 7 = Chủ nhật).', example: 2 },
      start: { type: 'string', pattern: '^([01]\\d|2[0-3]):[0-5]\\d$', example: '07:30' },
      end: { type: 'string', pattern: '^(([01]\\d|2[0-3]):[0-5]\\d|24:00)$', example: '09:30' },
    },
  },
  TimetableTerm: {
    type: 'object',
    required: ['academicYear', 'semester', 'startsOn', 'endsOn'],
    additionalProperties: false,
    properties: {
      academicYear: { type: 'string', pattern: '^\\d{4}-\\d{4}$', example: '2025-2026' },
      semester: { type: 'string', minLength: 1, maxLength: 30, example: 'HK1' },
      startsOn: {
        type: 'string',
        format: 'date',
        description: 'Ngày bắt đầu sớm nhất trong các lớp liên quan của học kỳ (YYYY-MM-DD).',
        example: '2025-09-01',
      },
      endsOn: {
        type: 'string',
        format: 'date',
        description: 'Ngày kết thúc muộn nhất trong các lớp liên quan của học kỳ (YYYY-MM-DD).',
        example: '2025-12-20',
      },
    },
  },
  TimetableResponse: {
    type: 'object',
    required: ['weekStart', 'terms', 'items'],
    additionalProperties: false,
    properties: {
      weekStart: { type: 'string', format: 'date', description: 'Ngày thứ hai đầu tuần đang xem.', example: '2025-09-01' },
      terms: {
        type: 'array',
        items: { $ref: '#/components/schemas/TimetableTerm' },
        description: 'Các cặp năm học và học kỳ duy nhất trong phạm vi trước khi lọc, kèm ngày bắt đầu và kết thúc.',
      },
      items: {
        type: 'array',
        items: { $ref: '#/components/schemas/TimetableItem' },
        description: 'Danh sách các ca học trong tuần, sắp theo ngày, giờ bắt đầu và mã lớp tăng dần.',
      },
    },
  },
  StudentTodayItem: {
    type: 'object',
    required: ['classId', 'code', 'name', 'date', 'start', 'end'],
    additionalProperties: false,
    properties: {
      classId: { type: 'string', format: 'uuid' },
      code: { type: 'string', example: 'INT2204-01' },
      name: { type: 'string', example: 'Lập trình hướng đối tượng' },
      date: { type: 'string', format: 'date', example: '2025-09-02' },
      start: { type: 'string', pattern: '^([01]\\d|2[0-3]):[0-5]\\d$', example: '07:30' },
      end: { type: 'string', pattern: '^(([01]\\d|2[0-3]):[0-5]\\d|24:00)$', example: '09:30' },
    },
  },
  StudentClassAttendanceSummary: {
    type: 'object',
    required: ['classId', 'absent'],
    additionalProperties: false,
    properties: {
      classId: { type: 'string', format: 'uuid' },
      absent: { type: 'integer', minimum: 0, description: 'Số buổi vắng (ABSENT) của sinh viên trong lớp.', example: 1 },
    },
  },
  StudentDashboardResponse: {
    type: 'object',
    required: ['classes', 'today', 'attendance', 'unreadCount'],
    additionalProperties: false,
    description: 'Dữ liệu trang chủ dành cho STUDENT (chỉ gồm các lớp đang học).',
    properties: {
      classes: {
        type: 'array',
        items: { $ref: '#/components/schemas/Class' },
      },
      today: {
        type: 'array',
        items: { $ref: '#/components/schemas/StudentTodayItem' },
        description: 'Các ca học trong ngày hôm nay theo giờ Việt Nam.',
      },
      attendance: {
        type: 'array',
        items: { $ref: '#/components/schemas/StudentClassAttendanceSummary' },
      },
      unreadCount: { type: 'integer', minimum: 0, description: 'Số thông báo chưa đọc của sinh viên.', example: 2 },
    },
  },
  TeacherDashboardClassItem: {
    type: 'object',
    required: ['class', 'stats'],
    additionalProperties: false,
    properties: {
      class: { $ref: '#/components/schemas/Class' },
      stats: { $ref: '#/components/schemas/Stats' },
    },
  },
  TeacherDashboardResponse: {
    type: 'object',
    required: ['terms', 'stats', 'classes'],
    additionalProperties: false,
    description: 'Dữ liệu trang chủ dành cho TEACHER (tổng hợp theo lượt học active của các lớp phụ trách).',
    properties: {
      terms: {
        type: 'array',
        items: { $ref: '#/components/schemas/Term' },
      },
      stats: { $ref: '#/components/schemas/Stats' },
      classes: {
        type: 'array',
        items: { $ref: '#/components/schemas/TeacherDashboardClassItem' },
      },
    },
  },
  UsersByRole: {
    type: 'object',
    required: ['STUDENT', 'TEACHER', 'ADMIN'],
    additionalProperties: false,
    properties: {
      STUDENT: { type: 'integer', minimum: 0, example: 120 },
      TEACHER: { type: 'integer', minimum: 0, example: 12 },
      ADMIN: { type: 'integer', minimum: 0, example: 2 },
    },
  },
  PublicationCounts: {
    type: 'object',
    required: ['UNPUBLISHED', 'PUBLISHED', 'CHANGED'],
    additionalProperties: false,
    properties: {
      UNPUBLISHED: { type: 'integer', minimum: 0, example: 3 },
      PUBLISHED: { type: 'integer', minimum: 0, example: 5 },
      CHANGED: { type: 'integer', minimum: 0, example: 2 },
    },
  },
  AdminDashboardResponse: {
    type: 'object',
    required: [
      'terms',
      'userCount',
      'usersByRole',
      'classCount',
      'openCount',
      'publishedCount',
      'publicationCounts',
      'classes',
    ],
    additionalProperties: false,
    description: 'Dữ liệu trang chủ dành cho ADMIN (tài khoản toàn hệ thống, lớp lọc theo học kỳ).',
    properties: {
      terms: {
        type: 'array',
        items: { $ref: '#/components/schemas/Term' },
      },
      userCount: { type: 'integer', minimum: 0, example: 134 },
      usersByRole: { $ref: '#/components/schemas/UsersByRole' },
      classCount: { type: 'integer', minimum: 0, example: 10 },
      openCount: { type: 'integer', minimum: 0, example: 6 },
      publishedCount: {
        type: 'integer',
        minimum: 0,
        description: 'Tổng số lớp đã từng công bố điểm (PUBLISHED + CHANGED).',
        example: 7,
      },
      publicationCounts: { $ref: '#/components/schemas/PublicationCounts' },
      classes: {
        type: 'array',
        items: { $ref: '#/components/schemas/Class' },
      },
    },
  },
  DashboardResponse: {
    oneOf: [
      { $ref: '#/components/schemas/StudentDashboardResponse' },
      { $ref: '#/components/schemas/TeacherDashboardResponse' },
      { $ref: '#/components/schemas/AdminDashboardResponse' },
    ],
    description: 'Phản hồi union theo vai trò đang đăng nhập: STUDENT, TEACHER hoặc ADMIN.',
  },
};

const paths = {
  '/api/classes/{id}/stats': {
    get: {
      tags: ['Báo cáo'],
      summary: 'Thống kê điểm và chuyên cần của lớp (TEACHER)',
      description: 'Giảng viên phụ trách xem các chỉ số thống kê, phổ điểm 11 nhóm, chuyên cần và danh sách điểm hiện hành của sinh viên đang học.',
      security: bearerSecurity,
      parameters: [{ $ref: '#/components/parameters/IdParam' }],
      responses: {
        200: jsonResponse('Thống kê và bảng điểm hiện hành của lớp học phần.', 'ClassStatsResponse'),
        400: { $ref: '#/components/responses/ValidationError' },
        401: { $ref: '#/components/responses/UnauthenticatedError' },
        403: { $ref: '#/components/responses/ForbiddenError' },
        404: { $ref: '#/components/responses/NotFoundError' },
      },
    },
  },
  '/api/classes/{id}/grades.xlsx': {
    get: {
      tags: ['Báo cáo'],
      summary: 'Xuất bảng điểm Excel (.xlsx) của lớp (TEACHER)',
      description: 'Giảng viên phụ trách tải tệp Excel OOXML bảng điểm hiện hành của sinh viên đang học. Trả về dữ liệu nhị phân với Cache-Control: no-store; lỗi trả JSON như các API khác.',
      security: bearerSecurity,
      parameters: [{ $ref: '#/components/parameters/IdParam' }],
      responses: {
        200: {
          description: 'Tệp Excel (.xlsx) bảng điểm hiện hành của lớp học phần.',
          headers: {
            'Content-Disposition': {
              description: 'Tệp đính kèm với tên an toàn kết thúc bằng .xlsx.',
              schema: {
                type: 'string',
                example: 'attachment; filename="grades-00000000-0000-0000-0000-000000000000.xlsx"',
              },
            },
            'Cache-Control': {
              description: 'Không lưu đệm tệp xuất bảng điểm.',
              schema: { type: 'string', enum: ['no-store'], example: 'no-store' },
            },
          },
          content: {
            [XLSX_MIME]: {
              schema: {
                type: 'string',
                format: 'binary',
              },
            },
          },
        },
        400: { $ref: '#/components/responses/ValidationError' },
        401: { $ref: '#/components/responses/UnauthenticatedError' },
        403: { $ref: '#/components/responses/ForbiddenError' },
        404: { $ref: '#/components/responses/NotFoundError' },
      },
    },
  },
  '/api/timetable': {
    get: {
      tags: ['Lịch & Tổng quan'],
      summary: 'Lịch học hoặc lịch giảng dạy theo tuần (STUDENT, TEACHER)',
      description: 'Sinh viên xem lịch các lớp đang học; giảng viên xem lịch các lớp phụ trách. Hỗ trợ lọc theo năm học, học kỳ và ngày thứ hai bắt đầu tuần. ADMIN bị từ chối với mã 403.',
      security: bearerSecurity,
      parameters: [
        weekStartParam,
        { $ref: '#/components/parameters/AcademicYearQuery' },
        { $ref: '#/components/parameters/SemesterQuery' },
      ],
      responses: {
        200: jsonResponse('Lịch tuần và danh sách học kỳ trong phạm vi.', 'TimetableResponse'),
        400: { $ref: '#/components/responses/ValidationError' },
        401: { $ref: '#/components/responses/UnauthenticatedError' },
        403: { $ref: '#/components/responses/ForbiddenError' },
      },
    },
  },
  '/api/dashboard': {
    get: {
      tags: ['Lịch & Tổng quan'],
      summary: 'Tổng quan trang chủ theo vai trò (STUDENT, TEACHER, ADMIN)',
      description: 'Trả về cấu trúc dashboard phù hợp vai trò đăng nhập. STUDENT không nhận tham số lọc; TEACHER và ADMIN hỗ trợ lọc theo academicYear và semester.',
      security: bearerSecurity,
      parameters: [
        { $ref: '#/components/parameters/AcademicYearQuery' },
        { $ref: '#/components/parameters/SemesterQuery' },
      ],
      responses: {
        200: jsonResponse('Dữ liệu dashboard theo vai trò người dùng.', 'DashboardResponse'),
        400: { $ref: '#/components/responses/ValidationError' },
        401: { $ref: '#/components/responses/UnauthenticatedError' },
        403: { $ref: '#/components/responses/ForbiddenError' },
      },
    },
  },
};

module.exports = { paths, schemas };
