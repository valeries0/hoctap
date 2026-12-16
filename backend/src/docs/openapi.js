const learning = require('./learning');
const organization = require('./organization');
const feedback = require('./feedback');
const accounts = require('./accounts');
const classes = require('./classes');
const attendance = require('./attendance');
// grades.js khai báo cả bảng điểm và hai endpoint thông báo cùng các schema Notification.
const grades = require('./grades');
// reports.js khai báo cả báo cáo, xuất Excel, /api/timetable và /api/dashboard.
const reports = require('./reports');

function mergePaths(...groups) {
  const merged = {};
  for (const group of groups) {
    for (const [pathKey, methods] of Object.entries(group)) {
      merged[pathKey] = { ...(merged[pathKey] || {}), ...methods };
    }
  }
  return merged;
}

function errorSchema(codes) {
  return {
    type: 'object',
    required: ['message', 'code'],
    additionalProperties: false,
    properties: {
      message: { type: 'string', description: 'Thông điệp lỗi tiếng Việt an toàn.' },
      code: codes
        ? { type: 'string', enum: codes }
        : { type: 'string', description: 'Mã lỗi chuẩn hóa của API.' },
    },
  };
}

function errorResponse(description, codes) {
  return {
    description,
    content: { 'application/json': { schema: errorSchema(codes) } },
  };
}

const sharedSchemas = {
  Ok: {
    type: 'object',
    required: ['ok'],
    additionalProperties: false,
    properties: {
      ok: { type: 'boolean', enum: [true], example: true },
    },
  },
  Error: errorSchema(),
  Role: {
    type: 'string',
    enum: ['STUDENT', 'TEACHER', 'ADMIN'],
    description: 'Vai trò tài khoản trong hệ thống.',
  },
  PublicationState: {
    type: 'string',
    enum: ['UNPUBLISHED', 'PUBLISHED', 'CHANGED'],
    description: 'Trạng thái công bố điểm của lớp học phần.',
  },
  Person: {
    type: 'object',
    required: ['id', 'code', 'fullName'],
    additionalProperties: false,
    properties: {
      id: { type: 'string', format: 'uuid' },
      code: { type: 'string', example: 'GV001' },
      fullName: { type: 'string', example: 'Nguyễn Văn A' },
    },
  },
  Term: {
    type: 'object',
    required: ['academicYear', 'semester'],
    additionalProperties: false,
    properties: {
      academicYear: { type: 'string', pattern: '^\\d{4}-\\d{4}$', example: '2025-2026' },
      semester: { type: 'string', minLength: 1, maxLength: 30, example: 'HK1' },
    },
  },
};

const healthPaths = {
  '/api/health': {
    get: {
      tags: ['Hệ thống'],
      summary: 'Kiểm tra API',
      description: 'Endpoint công khai kiểm tra tiến trình API đang hoạt động.',
      responses: {
        200: {
          description: 'API sẵn sàng.',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/Ok' } } },
        },
      },
    },
  },
  '/api/health/db': {
    get: {
      tags: ['Hệ thống'],
      summary: 'Kiểm tra kết nối PostgreSQL',
      description: 'Endpoint công khai kiểm tra kết nối tới cơ sở dữ liệu PostgreSQL.',
      responses: {
        200: {
          description: 'Cơ sở dữ liệu sẵn sàng.',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/Ok' } } },
        },
        503: errorResponse('Chưa kết nối được cơ sở dữ liệu.', ['DB_UNAVAILABLE']),
      },
    },
  },
};

module.exports = {
  openapi: '3.0.3',
  info: {
    title: 'API Hệ thống quản lý học tập (hoctap)',
    version: '1.0.0',
    description: 'Tài liệu REST API hoctap v1. Mọi endpoint ngoài health, docs, đăng ký và đăng nhập yêu cầu Bearer JWT trong header Authorization.',
  },
  servers: [
    { url: '/', description: 'Máy chủ hiện tại' },
  ],
  tags: [
    { name: 'Hệ thống', description: 'Kiểm tra trạng thái dịch vụ và cơ sở dữ liệu.' },
    { name: 'Tài khoản', description: 'Đăng ký, đăng nhập, phiên và hồ sơ cá nhân (R01).' },
    { name: 'Quản trị', description: 'Quản lý tài khoản và phân công giảng viên (R02).' },
    { name: 'Lớp học phần', description: 'Danh mục, tạo lớp, chi tiết, mở/đóng và danh sách sinh viên (R03).' },
    { name: 'Đăng ký học phần', description: 'Đăng ký, rút và khôi phục đăng ký lớp học phần (R04).' },
    { name: 'Điểm danh', description: 'Quản lý buổi học, ghi nhận điểm danh và tra cứu số buổi vắng (R05).' },
    { name: 'Bảng điểm', description: 'Thiết lập thành phần điểm, nhập điểm, công bố và tra cứu kết quả (R06–R07).' },
    { name: 'Thông báo', description: 'Xem thông báo của bản thân và đánh dấu đã đọc.' },
    { name: 'Báo cáo', description: 'Thống kê lớp học phần và xuất bảng điểm Excel (R08).' },
    { name: 'Lịch & Tổng quan', description: 'Lịch học theo tuần và trang tổng quan theo vai trò (R09–R10).' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'JWT HS256 nhận từ POST /api/auth/login hoặc POST /api/auth/replace-session.',
      },
    },
    parameters: {
      IdParam: {
        name: 'id',
        in: 'path',
        required: true,
        description: 'Định danh UUID của tài nguyên.',
        schema: { type: 'string', format: 'uuid' },
      },
      AcademicYearQuery: {
        name: 'academicYear',
        in: 'query',
        required: false,
        description: 'Năm học dạng YYYY-YYYY hai năm liên tiếp.',
        schema: { type: 'string', pattern: '^\\d{4}-\\d{4}$', example: '2025-2026' },
      },
      SemesterQuery: {
        name: 'semester',
        in: 'query',
        required: false,
        description: 'Học kỳ (1–30 ký tự).',
        schema: { type: 'string', minLength: 1, maxLength: 30, example: 'HK1' },
      },
    },
    responses: {
      ValidationError: errorResponse('Dữ liệu đầu vào không hợp lệ.', ['VALIDATION']),
      UnauthenticatedError: errorResponse('Chưa đăng nhập hoặc phiên không còn hợp lệ.', ['UNAUTHENTICATED']),
      ForbiddenError: errorResponse('Không có quyền thực hiện thao tác này.', ['FORBIDDEN']),
      NotFoundError: errorResponse('Không tìm thấy tài nguyên.', ['NOT_FOUND']),
      TooLargeError: errorResponse('Dữ liệu gửi lên vượt quá giới hạn 1 MB.', ['TOO_LARGE']),
      ConcurrentUpdateError: errorResponse('Xung đột cập nhật đồng thời, vui lòng tải lại và thử lại.', ['CONCURRENT_UPDATE']),
      InternalError: errorResponse('Lỗi hệ thống.', ['INTERNAL']),
    },
    schemas: {
      ...sharedSchemas,
      ...accounts.schemas,
      ...feedback.schemas,
      ...learning.schemas,
      ...organization.schemas,
      ...require('./progress').schemas,
      ...classes.schemas,
      ...attendance.schemas,
      ...grades.schemas,
      ...reports.schemas,
    },
  },
  paths: mergePaths(
    healthPaths,
    accounts.paths,
    require('./reset'),
    feedback.paths,
    learning.paths,
    organization.paths,
    require('./progress').paths,
    require('./finance'),
    require('./exams'),
    classes.paths,
    attendance.paths,
    grades.paths,
    reports.paths,
  ),
};
