const { z } = require('zod');

// Thông báo kiểm tra dữ liệu mặc định bằng tiếng Việt
z.config(z.locales.vi());

class HttpError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Kiểm tra dữ liệu bằng Zod; lỗi trả về 400 kèm thông điệp dễ đọc
const parse = (schema, data) => {
  const r = schema.safeParse(data ?? {});
  if (!r.success) {
    const msg = r.error.issues
      .map((i) => (i.path.length ? `${i.path.join('.')}: ${i.message}` : i.message))
      .slice(0, 4)
      .join('; ');
    throw new HttpError(400, msg, 'VALIDATION');
  }
  return r.data;
};

const toInt = (v, fallback = null) => {
  const n = Number(v);
  return Number.isInteger(n) ? n : fallback;
};

// Phân trang chuẩn: ?page=1&limit=20 (tối đa maxLimit)
const paging = (query, { limit = 20, maxLimit = 100 } = {}) => {
  const page = Math.max(1, toInt(query.page, 1));
  const take = Math.min(maxLimit, Math.max(1, toInt(query.limit, limit)));
  return { page, take, skip: (page - 1) * take };
};

module.exports = { HttpError, asyncHandler, parse, toInt, paging };
