const express = require('express');
const multer = require('multer');
const { z } = require('zod');
const { asyncHandler, parse, HttpError } = require('../utils/http');
const { authenticate, allow } = require('../middlewares/auth');
const feedback = require('../services/feedback');

const router = express.Router();
const id = z.uuid();
const empty = z.strictObject({});
const target = z.union([
  z.literal('SYSTEM'),
  z.string().refine(value => {
    const [kind, unitId, ...rest] = value.split(':');
    return !rest.length && ['FACULTY', 'DEPARTMENT'].includes(kind) && id.safeParse(unitId).success;
  }, 'Đơn vị tiếp nhận không hợp lệ.'),
]);
const message = z.string().trim().min(1, 'Vui lòng nhập nội dung.').max(4000).regex(/^[^\0]+$/);
const create = z.strictObject({
  target,
  title: z.string().trim().max(160).regex(/^[^\0]*$/).optional(),
  topic: z.string().trim().min(1).max(80).regex(/^[^\0]+$/),
  body: message,
});
const multipart = multer({
  storage: multer.memoryStorage(),
  limits: { files: 5, fileSize: 5 * 1024 * 1024, fields: 4, fieldSize: 20_000, parts: 10 },
}).array('files', 5);

function upload(req, res, next) {
  multipart(req, res, error => {
    if (!error) return next();
    return next(new HttpError(400, 'Biểu mẫu không hợp lệ hoặc vượt giới hạn 5 tệp, mỗi tệp tối đa 5 MB.', 'VALIDATION'));
  });
}

function attachment(file) {
  const { buffer } = file;
  const matches = (ext, bytes) => ext.test(file.originalname) && buffer.subarray(0, bytes.length).equals(bytes);
  const valid = matches(/\.pdf$/i, Buffer.from('%PDF-')) ||
    matches(/\.png$/i, Buffer.from('89504e470d0a1a0a', 'hex')) ||
    matches(/\.jpe?g$/i, Buffer.from('ffd8ff', 'hex'));
  if (!valid) throw new HttpError(400, 'Chỉ nhận tệp PDF, PNG hoặc JPEG có định dạng khớp với tên tệp.', 'VALIDATION');
  const utf8 = Buffer.from(file.originalname, 'latin1').toString('utf8');
  const name = utf8.includes('\uFFFD') ? file.originalname : utf8;
  return { name: parse(z.string().min(1).max(220).regex(/^[^/\\\x00-\x1f]+$/), name), data: buffer };
}

router.use('/feedback', authenticate, (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  parse(empty, req.query);
  next();
});

router.get('/feedback/destinations', allow('TEACHER', 'STUDENT'), asyncHandler(async (req, res) => {
  res.json(await feedback.destinations(req.user));
}));

router.get('/feedback', asyncHandler(async (req, res) => {
  res.json(await feedback.list(req.user));
}));

router.post('/feedback', allow('TEACHER', 'STUDENT'), upload, asyncHandler(async (req, res) => {
  const input = parse(create, req.body);
  const files = (req.files || []).map(attachment);
  res.status(201).json(await feedback.submit(req.user, input, files));
}));

router.post('/feedback/:id/reply', allow('TEACHER', 'ADMIN'), asyncHandler(async (req, res) => {
  const params = parse(z.strictObject({ id }), req.params);
  const { reply } = parse(z.strictObject({ reply: message }), req.body);
  res.json(await feedback.reply(req.user, params.id, reply));
}));

router.get('/feedback/:id/files/:fileId', asyncHandler(async (req, res) => {
  const params = parse(z.strictObject({ id, fileId: id }), req.params);
  const file = await feedback.download(req.user, params.id, params.fileId);
  res.attachment(file.name).type('application/octet-stream').send(Buffer.from(file.data));
}));

module.exports = router;
