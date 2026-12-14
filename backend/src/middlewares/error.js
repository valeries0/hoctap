const { HttpError } = require('../utils/http');

const notFound = (req, res) => res.status(404).json({ message: 'Không tìm thấy đường dẫn', code: 'NOT_FOUND' });

function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (err instanceof HttpError) return res.status(err.status).json({ message: err.message, code: err.code });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ message: 'JSON không hợp lệ', code: 'VALIDATION' });
  if (err.status === 413) return res.status(413).json({ message: 'Dữ liệu quá lớn', code: 'TOO_LARGE' });
  console.error(err);
  res.status(500).json({ message: 'Lỗi hệ thống', code: 'INTERNAL' });
}

module.exports = { notFound, errorHandler };
