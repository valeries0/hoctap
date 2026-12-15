const { z } = require('zod');
const { profileSchema, updateProfileSchema } = require('../schemas/users');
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
  PendingRegistration: {
    type: 'object', required: ['approval', 'user'],
    properties: { approval: { type: 'string', enum: ['PENDING'] }, user: { $ref: '#/components/schemas/User' } },
  },
  SessionChoice: {
    type: 'object', required: ['challenge', 'startedAt', 'code', 'message'],
    properties: {
      challenge: { type: 'string' }, startedAt: { type: 'string', format: 'date-time' },
      code: { type: 'string', enum: ['SESSION_CONFLICT'] }, message: { type: 'string' },
    },
  },
  ReplaceSession: {
    type: 'object', required: ['challenge'], additionalProperties: false,
    properties: { challenge: { type: 'string', maxLength: 1024 } },
  },
  User: {
    type: 'object',
    required: ['id', 'code', 'email', 'fullName', 'phone', 'role', 'locked'],
    additionalProperties: false,
    properties: {
      id: { type: 'string', format: 'uuid' },
      code: { type: 'string', pattern: '^[A-Za-z0-9_-]{3,32}$', example: 'SV2025001' },
      email: { type: 'string', format: 'email', maxLength: 254, example: 'sv01@hoctap.edu.vn' },
      fullName: { type: 'string', minLength: 2, maxLength: 100, example: 'Trần Minh Anh' },
      phone: {
        type: 'string',
        nullable: true,
        pattern: '^[0-9 +()-]{8,20}$',
        description: 'Số điện thoại hợp lệ có ít nhất 8 chữ số, hoặc null.',
        example: '0901234567',
      },
      role: { $ref: '#/components/schemas/Role' },
      locked: { type: 'boolean', example: false },
      approval: { type: 'string', enum: ['PENDING', 'APPROVED', 'REJECTED'] },
      major: { type: 'object', nullable: true, properties: { name: { type: 'string' } } },
    },
  },
  AuthResponse: {
    type: 'object',
    required: ['token', 'expiresAt', 'user'],
    additionalProperties: false,
    properties: {
      token: { type: 'string', description: 'JWT HS256 dùng cho Authorization Bearer.' },
      expiresAt: { type: 'string', format: 'date-time', description: 'Thời điểm hết hạn phiên (ISO 8601 UTC).' },
      user: { $ref: '#/components/schemas/User' },
    },
  },
  RegisterRequest: {
    type: 'object',
    required: ['code', 'email', 'fullName', 'password', 'majorId'],
    additionalProperties: false,
    properties: {
      majorId: { type: 'string', format: 'uuid' },
      code: { type: 'string', pattern: '^[A-Za-z0-9_-]{3,32}$', example: 'SV2025001' },
      email: { type: 'string', format: 'email', maxLength: 254, example: 'sv01@hoctap.edu.vn' },
      fullName: { type: 'string', minLength: 2, maxLength: 100, example: 'Trần Minh Anh' },
      password: {
        type: 'string',
        format: 'password',
        minLength: 8,
        maxLength: 72,
        description: 'Từ 8 ký tự và tối đa 72 byte UTF-8.',
      },
    },
  },
  LoginRequest: {
    type: 'object',
    required: ['identifier', 'password'],
    additionalProperties: false,
    properties: {
      identifier: {
        type: 'string',
        minLength: 1,
        maxLength: 254,
        description: 'Email hoặc mã số tài khoản.',
        example: 'SV2025001',
      },
      password: {
        type: 'string',
        format: 'password',
        minLength: 1,
        maxLength: 72,
        description: 'Mật khẩu không rỗng, tối đa 72 byte UTF-8.',
      },
    },
  },
  UpdateMeRequest: {
    type: 'object',
    minProperties: 1,
    additionalProperties: false,
    description: 'Cần cung cấp ít nhất một trường để cập nhật hồ sơ.',
    properties: {
      fullName: { type: 'string', minLength: 2, maxLength: 100 },
      email: { type: 'string', format: 'email', maxLength: 254 },
      phone: {
        type: 'string',
        nullable: true,
        pattern: '^[0-9 +()-]{8,20}$',
        description: 'Số điện thoại có ít nhất 8 chữ số hoặc null để xóa.',
      },
    },
  },
  PrivateProfile: z.toJSONSchema(profileSchema, { target: 'openapi-3.0' }),
  UpdatePrivateProfile: {
    ...z.toJSONSchema(updateProfileSchema, { target: 'openapi-3.0' }),
    minProperties: 1,
    description: 'Chỉ gửi trường thay đổi. Gửi null để xóa. Ngày sinh và ngày cấp không được ở tương lai. Ngày cấp không trước ngày sinh.',
  },
  ChangePasswordRequest: {
    type: 'object',
    required: ['currentPassword', 'newPassword'],
    additionalProperties: false,
    properties: {
      currentPassword: { type: 'string', format: 'password', minLength: 1, maxLength: 72 },
      newPassword: { type: 'string', format: 'password', minLength: 8, maxLength: 72 },
    },
  },
  UserListResponse: {
    type: 'object',
    required: ['items'],
    additionalProperties: false,
    properties: {
      items: {
        type: 'array',
        items: { $ref: '#/components/schemas/User' },
      },
    },
  },
  AdminCreateUserRequest: {
    type: 'object',
    required: ['code', 'email', 'fullName', 'password', 'role'],
    additionalProperties: false,
    properties: {
      facultyId: { type: 'string', format: 'uuid', description: 'Bắt buộc với giảng viên.' },
      code: { type: 'string', pattern: '^[A-Za-z0-9_-]{3,32}$', example: 'GV2025001' },
      email: { type: 'string', format: 'email', maxLength: 254, example: 'gv01@hoctap.edu.vn' },
      fullName: { type: 'string', minLength: 2, maxLength: 100, example: 'Lê Hoàng Nam' },
      password: { type: 'string', format: 'password', minLength: 8, maxLength: 72 },
      role: {
        type: 'string',
        enum: ['TEACHER', 'ADMIN'],
        description: 'Chỉ được cấp tài khoản giảng viên hoặc quản trị viên.',
      },
    },
  },
  AdminUpdateUserRequest: {
    type: 'object',
    minProperties: 1,
    additionalProperties: false,
    description: 'Khi đổi sang TEACHER cần khoa, đổi sang STUDENT cần ngành.',
    properties: {
      facultyId: { type: 'string', format: 'uuid' },
      majorId: { type: 'string', format: 'uuid' },
      role: { $ref: '#/components/schemas/Role' },
      approval: { type: 'string', enum: ['APPROVED', 'REJECTED'], description: 'Gửi riêng để xét duyệt sinh viên.' },
      locked: { type: 'boolean' },
    },
  },
  AssignTeacherRequest: {
    type: 'object',
    required: ['teacherId'],
    additionalProperties: false,
    properties: {
      teacherId: { type: 'string', format: 'uuid', description: 'UUID của giảng viên đang hoạt động.' },
    },
  },
};

const paths = {
  '/api/auth/register': {
    post: {
      tags: ['Tài khoản'],
      summary: 'Đăng ký tài khoản sinh viên',
      description: 'Khách tự đăng ký tài khoản mới. Hệ thống luôn gán vai trò STUDENT và chờ quản trị viên duyệt. Gửi trường role hoặc trường thừa sẽ bị từ chối với lỗi 400 VALIDATION.',
      requestBody: jsonBody('RegisterRequest'),
      responses: {
        201: jsonResponse('Đã ghi nhận đăng ký. Chưa cấp phiên.', 'PendingRegistration'),
        400: { $ref: '#/components/responses/ValidationError' },
        409: errorResponse('Email hoặc mã số đã tồn tại, hoặc xung đột cập nhật.', ['EMAIL_TAKEN', 'CODE_TAKEN', 'CONCURRENT_UPDATE']),
        413: { $ref: '#/components/responses/TooLargeError' },
        500: { $ref: '#/components/responses/InternalError' },
      },
    },
  },
  '/api/auth/login': {
    post: {
      tags: ['Tài khoản'],
      summary: 'Đăng nhập bằng mã số hoặc email',
      description: 'Xác thực người dùng và tạo phiên mới.',
      requestBody: jsonBody('LoginRequest'),
      responses: {
        200: jsonResponse('Đăng nhập thành công.', 'AuthResponse'),
        400: { $ref: '#/components/responses/ValidationError' },
        401: errorResponse('Mã số, email hoặc mật khẩu không đúng.', ['INVALID_CREDENTIALS']),
        403: errorResponse('Tài khoản bị khóa hoặc chưa được duyệt.', ['ACCOUNT_LOCKED', 'ACCOUNT_PENDING', 'ACCOUNT_REJECTED']),
        409: jsonResponse('Đang có phiên khác. Giữ phiên trước hoặc xác nhận chuyển phiên.', 'SessionChoice'),
        500: { $ref: '#/components/responses/InternalError' },
      },
    },
  },
  '/api/auth/replace-session': {
    post: {
      tags: ['Tài khoản'], summary: 'Dùng vé xác nhận trong 120 giây để thay thế phiên trước',
      requestBody: jsonBody('ReplaceSession'),
      responses: {
        200: jsonResponse('Đã thu hồi phiên trước và cấp phiên mới.', 'AuthResponse'),
        400: { $ref: '#/components/responses/ValidationError' },
        403: { $ref: '#/components/responses/ForbiddenError' },
        409: errorResponse('Vé hết hạn hoặc phiên đã thay đổi.', ['STALE_CHALLENGE', 'CONCURRENT_UPDATE']),
      },
    },
  },
  '/api/auth/session': {
    get: {
      tags: ['Tài khoản'], summary: 'Kiểm tra hiệu lực phiên', security: bearerSecurity,
      responses: { 204: { description: 'Phiên còn hiệu lực.' }, 401: { $ref: '#/components/responses/UnauthenticatedError' } },
    },
  },
  '/api/auth/logout': {
    post: {
      tags: ['Tài khoản'],
      summary: 'Đăng xuất phiên hiện tại',
      description: 'Thu hồi phiên hiện tại của token đang sử dụng. Không nhận body.',
      security: bearerSecurity,
      responses: {
        200: jsonResponse('Đã thu hồi phiên hiện tại.', 'Ok'),
        400: { $ref: '#/components/responses/ValidationError' },
        401: { $ref: '#/components/responses/UnauthenticatedError' },
        409: { $ref: '#/components/responses/ConcurrentUpdateError' },
      },
    },
  },
  '/api/me': {
    get: {
      tags: ['Tài khoản'],
      summary: 'Lấy thông tin hồ sơ hiện tại',
      security: bearerSecurity,
      responses: {
        200: jsonResponse('Thông tin tài khoản đang đăng nhập.', 'User'),
        400: { $ref: '#/components/responses/ValidationError' },
        401: { $ref: '#/components/responses/UnauthenticatedError' },
      },
    },
    patch: {
      tags: ['Tài khoản'],
      summary: 'Cập nhật hồ sơ cá nhân',
      description: 'Chỉ cập nhật các trường được gửi lên (fullName, email, phone).',
      security: bearerSecurity,
      requestBody: jsonBody('UpdateMeRequest'),
      responses: {
        200: jsonResponse('Hồ sơ sau khi cập nhật.', 'User'),
        400: { $ref: '#/components/responses/ValidationError' },
        401: { $ref: '#/components/responses/UnauthenticatedError' },
        409: errorResponse('Email đã được sử dụng hoặc xung đột cập nhật.', ['EMAIL_TAKEN', 'CONCURRENT_UPDATE']),
      },
    },
  },
  '/api/me/profile': {
    get: {
      tags: ['Tài khoản'],
      summary: 'Xem thông tin cá nhân bổ sung của chính mình',
      security: bearerSecurity,
      responses: {
        200: jsonResponse('Các trường đã khai báo.', 'PrivateProfile'),
        400: { $ref: '#/components/responses/ValidationError' },
        401: { $ref: '#/components/responses/UnauthenticatedError' },
      },
    },
    patch: {
      tags: ['Tài khoản'],
      summary: 'Cập nhật thông tin cá nhân bổ sung của chính mình',
      security: bearerSecurity,
      requestBody: jsonBody('UpdatePrivateProfile'),
      responses: {
        200: jsonResponse('Hồ sơ riêng sau cập nhật.', 'PrivateProfile'),
        400: { $ref: '#/components/responses/ValidationError' },
        401: { $ref: '#/components/responses/UnauthenticatedError' },
        409: { $ref: '#/components/responses/ConcurrentUpdateError' },
      },
    },
  },
  '/api/me/password': {
    put: {
      tags: ['Tài khoản'],
      summary: 'Đổi mật khẩu',
      description: 'Đổi mật khẩu và thu hồi toàn bộ phiên đang hoạt động của tài khoản.',
      security: bearerSecurity,
      requestBody: jsonBody('ChangePasswordRequest'),
      responses: {
        200: jsonResponse('Đổi mật khẩu thành công và đã thu hồi mọi phiên.', 'Ok'),
        400: errorResponse('Dữ liệu sai hoặc mật khẩu hiện tại không đúng.', ['VALIDATION', 'WRONG_PASSWORD']),
        401: { $ref: '#/components/responses/UnauthenticatedError' },
        409: { $ref: '#/components/responses/ConcurrentUpdateError' },
      },
    },
  },
  '/api/admin/users': {
    get: {
      tags: ['Quản trị'],
      summary: 'Danh sách tài khoản (ADMIN)',
      description: 'Lọc tài khoản theo từ khóa, vai trò và trạng thái khóa, sắp theo mã tăng dần.',
      security: bearerSecurity,
      parameters: [
        {
          name: 'q',
          in: 'query',
          required: false,
          description: 'Tìm chuỗi con không phân biệt hoa thường theo mã, họ tên hoặc email.',
          schema: { type: 'string', maxLength: 100 },
        },
        {
          name: 'role',
          in: 'query',
          required: false,
          schema: { $ref: '#/components/schemas/Role' },
        },
        {
          name: 'approval', in: 'query', schema: { type: 'string', enum: ['PENDING', 'APPROVED', 'REJECTED'] },
        },
        {
          name: 'locked',
          in: 'query',
          required: false,
          description: 'Lọc theo trạng thái khóa (chỉ nhận chuỗi true hoặc false).',
          schema: { type: 'string', enum: ['true', 'false'] },
        },
      ],
      responses: {
        200: jsonResponse('Danh sách tài khoản.', 'UserListResponse'),
        400: { $ref: '#/components/responses/ValidationError' },
        401: { $ref: '#/components/responses/UnauthenticatedError' },
        403: { $ref: '#/components/responses/ForbiddenError' },
      },
    },
    post: {
      tags: ['Quản trị'],
      summary: 'Tạo tài khoản giảng viên hoặc quản trị viên (ADMIN)',
      description: 'Tạo tài khoản TEACHER hoặc ADMIN mà không tạo phiên đăng nhập cho người mới.',
      security: bearerSecurity,
      requestBody: jsonBody('AdminCreateUserRequest'),
      responses: {
        201: jsonResponse('Tài khoản vừa tạo.', 'User'),
        400: { $ref: '#/components/responses/ValidationError' },
        401: { $ref: '#/components/responses/UnauthenticatedError' },
        403: { $ref: '#/components/responses/ForbiddenError' },
        409: errorResponse('Email hoặc mã số đã tồn tại, hoặc xung đột cập nhật.', ['EMAIL_TAKEN', 'CODE_TAKEN', 'CONCURRENT_UPDATE']),
      },
    },
  },
  '/api/admin/users/{id}': {
    patch: {
      tags: ['Quản trị'],
      summary: 'Xét duyệt, đổi vai trò hoặc khóa/mở tài khoản (ADMIN)',
      description: 'Thay đổi vai trò hoặc khóa tài khoản sẽ thu hồi mọi phiên của người bị tác động.',
      security: bearerSecurity,
      parameters: [{ $ref: '#/components/parameters/IdParam' }],
      requestBody: jsonBody('AdminUpdateUserRequest'),
      responses: {
        200: jsonResponse('Tài khoản sau cập nhật.', 'User'),
        400: { $ref: '#/components/responses/ValidationError' },
        401: { $ref: '#/components/responses/UnauthenticatedError' },
        403: { $ref: '#/components/responses/ForbiddenError' },
        404: { $ref: '#/components/responses/NotFoundError' },
        409: errorResponse('Vi phạm bảo vệ tự thân, vai trò đang ràng buộc hoặc xung đột đồng thời.', ['SELF_PROTECTED', 'ROLE_IN_USE', 'ALREADY_REVIEWED', 'REVIEW_REQUIRED', 'CONCURRENT_UPDATE']),
      },
    },
  },
  '/api/admin/classes/{id}/teacher': {
    put: {
      tags: ['Quản trị'],
      summary: 'Phân công giảng viên phụ trách lớp (ADMIN)',
      description: 'Đổi giảng viên phụ trách lớp học phần. Lặp lại cùng giảng viên hiện tại vẫn giữ nguyên.',
      security: bearerSecurity,
      parameters: [{ $ref: '#/components/parameters/IdParam' }],
      requestBody: jsonBody('AssignTeacherRequest'),
      responses: {
        200: jsonResponse('Lớp học phần sau khi phân công.', 'Class'),
        400: { $ref: '#/components/responses/ValidationError' },
        401: { $ref: '#/components/responses/UnauthenticatedError' },
        403: { $ref: '#/components/responses/ForbiddenError' },
        404: { $ref: '#/components/responses/NotFoundError' },
        409: errorResponse('Giảng viên không hợp lệ/đang bị khóa hoặc xung đột đồng thời.', ['INVALID_TEACHER', 'CONCURRENT_UPDATE']),
      },
    },
  },
};

module.exports = { paths, schemas };
