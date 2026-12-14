const success = {
  description: 'Sẵn sàng',
  content: { 'application/json': { schema: { type: 'object', properties: { ok: { type: 'boolean' } } } } },
};

module.exports = {
  openapi: '3.0.3',
  info: { title: 'Tài liệu API', version: '0.1.0' },
  paths: {
    '/api/health': { get: { summary: 'Kiểm tra API', responses: { 200: success } } },
    '/api/health/db': { get: { summary: 'Kiểm tra PostgreSQL', responses: {
      200: success, 503: { description: 'Chưa kết nối được cơ sở dữ liệu' },
    } } },
  },
};
