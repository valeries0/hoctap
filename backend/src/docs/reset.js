const token = { type: 'string', pattern: '^[A-Za-z0-9_-]{43}$' };
const json = properties => ({
  content: { 'application/json': { schema: {
    type: 'object', additionalProperties: false, required: Object.keys(properties), properties,
  } } },
});

module.exports = {
  '/api/admin/users/{id}/password-reset': {
    post: {
      tags: ['Quản trị'], summary: 'Tạo liên kết đặt lại mật khẩu, thay thế liên kết trước',
      description: 'Chỉ quản trị viên cấp cho sinh viên hoặc giảng viên đã duyệt và chưa khóa. Mã có hiệu lực 15 phút, ghép vào /dat-lai-mat-khau# ở giao diện.',
      security: [{ bearerAuth: [] }],
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
      responses: {
        200: { description: 'Mã dùng một lần', ...json({ token, expiresAt: { type: 'string', format: 'date-time' } }) },
        400: { description: 'Yêu cầu không hợp lệ' },
        401: { description: 'Phiên không hợp lệ' },
        403: { description: 'Cần quyền quản trị' },
        404: { description: 'Không tìm thấy tài khoản' },
        409: { description: 'Tài khoản không đủ điều kiện' },
      },
    },
  },
  '/api/auth/reset-password': {
    post: {
      tags: ['Tài khoản'], summary: 'Đặt mật khẩu mới bằng liên kết một lần và thu hồi phiên',
      requestBody: { required: true, ...json({ token, newPassword: {
        type: 'string', format: 'password', minLength: 8, description: 'Tối đa 72 byte UTF-8.',
      } }) },
      responses: {
        200: { description: 'Đã đổi mật khẩu', ...json({ ok: { type: 'boolean' } }) },
        400: { description: 'Sai dữ liệu, mã không còn hiệu lực hoặc đã dùng' },
      },
    },
  },
};
