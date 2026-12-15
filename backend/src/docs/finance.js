const text = { type: 'string' };
const id = { type: 'string', format: 'uuid' };
const money = { type: 'integer', minimum: 0 };
const flag = { type: 'boolean' };
const term = { academicYear: text, semester: text };
const status = { type: 'string', enum: ['PENDING', 'PAID', 'CANCELLED'] };
const object = properties => ({ type: 'object', properties, required: Object.keys(properties) });
const list = properties => ({ type: 'array', items: object(properties) });
const json = fields => ({ 'application/json': { schema: object(fields) } });
const rate = { type: 'integer', minimum: 1, maximum: 100000000 };
const summary = { ...term, paid: money, due: money };
const item = { code: text, name: text, credits: money, rate, amount: money, paid: flag, withdrawn: flag };
const order = { ...term, id, amount: money };
const date = { type: 'string', format: 'date-time' };
function operation(summary, response, input, byId = false) {
  return {
    tags: ['Tài chính'], summary, security: [{ bearerAuth: [] }],
    ...(byId && { parameters: [{ name: 'id', in: 'path', required: true, schema: id }] }),
    ...(input && { requestBody: { required: true, content: json(input) } }),
    responses: {
      200: { description: 'Thành công', content: json(response) },
      400: { description: 'Dữ liệu không hợp lệ' },
      401: { description: 'Phiên không hợp lệ' },
      403: { description: 'Không có quyền' },
      404: { description: 'Không tìm thấy giao dịch' },
      409: { description: 'Công nợ hoặc trạng thái đã thay đổi' },
    },
  };
}

module.exports = {
  '/api/finance': {
    get: operation('Công nợ và lịch sử của chính sinh viên', {
      rate, terms: list({ ...summary, items: list(item) }),
      transactions: list({ ...order, status, fullName: text, createdAt: date, finishedAt: { ...date, nullable: true } }),
    }),
    post: operation('Tạo hoặc lấy lại giao dịch đang chờ của kỳ', order, term),
  },
  '/api/finance/{id}/pay': { post: operation('Thanh toán giả lập', { id, status }, null, true) },
  '/api/finance/{id}/cancel': { post: operation('Hủy giao dịch chờ', { id, status }, null, true) },
  '/api/admin/finance': {
    get: operation('Thống kê học phí từng kỳ', { rate, terms: list(summary) }),
    put: operation('Đặt giá mỗi tín chỉ, hủy yêu cầu chờ nếu giá đổi', { rate }, { rate }),
  },
};
