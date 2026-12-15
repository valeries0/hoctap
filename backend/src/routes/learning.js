const router = require('express').Router();
const { pipeline } = require('node:stream/promises');
const { isUtf8 } = require('node:buffer');
const { extname } = require('node:path');
const multer = require('multer');
const { z } = require('zod');
const { authenticate, allow } = require('../middlewares/auth');
const { parse, asyncHandler, HttpError } = require('../utils/http');
const learning = require('../services/learning');

const id = z.uuid().transform(value => value.toLowerCase());
const title = z.string().trim().min(1).max(160).regex(/^[^\0]+$/);
const message = z.string().trim().max(4000).regex(/^[^\0]*$/);
const url = z.string().trim().max(2048).regex(/^https?:\/\//i, 'Liên kết phải dùng HTTP hoặc HTTPS.')
  .pipe(z.httpUrl()).refine(value => {
    const link = new URL(value);
    return !link.username && !link.password && !/[\x00-\x20\\]/.test(value);
  }, 'Liên kết không hợp lệ.');
const material = z.strictObject({
  classId: id.optional(), title, message: message.optional(), url: z.union([z.literal(''), url]).optional(),
});
const announcement = z.strictObject({ title, message: message.min(1) });
const empty = z.strictObject({});

function upload(limit) {
  const max = limit * 1024 * 1024;
  const multipart = multer({
    storage: multer.memoryStorage(),
    limits: { files: 1, fileSize: max, fields: 4, fieldSize: 20000, parts: 6 },
  }).single('file');
  return (req, res, next) => {
    multipart(req, res, error => {
      if (error?.code === 'LIMIT_FILE_SIZE' || req.file?.size >= max) {
        return next(new HttpError(413, 'Tệp phải nhỏ hơn ' + limit + ' MB.', 'TOO_LARGE'));
      }
      if (error) return next(new HttpError(400, 'Biểu mẫu không hợp lệ. Chỉ nhận một tệp.', 'VALIDATION'));
      next();
    });
  };
}

function attachment(file) {
  if (!file) return null;
  const { buffer: data, originalname } = file;
  const utf8 = Buffer.from(originalname, 'latin1').toString('utf8');
  const name = parse(z.string().trim().min(1).max(220).regex(/^[^/\\\x00-\x1f\x7f\u202a-\u202e]+$/),
    utf8.includes('\uFFFD') ? originalname : utf8);
  const ext = extname(name).toLowerCase();
  const starts = bytes => data.subarray(0, bytes.length).equals(bytes);
  const valid = (ext === '.pdf' && starts(Buffer.from('%PDF-'))) ||
    (ext === '.png' && starts(Buffer.from('89504e470d0a1a0a', 'hex'))) ||
    (['.jpg', '.jpeg'].includes(ext) && starts(Buffer.from('ffd8ff', 'hex'))) ||
    (['.zip', '.docx', '.pptx', '.xlsx'].includes(ext) && starts(Buffer.from('504b0304', 'hex'))) ||
    (['.txt', '.csv'].includes(ext) && isUtf8(data) && !data.includes(0));
  if (!data.length || !valid) {
    throw new HttpError(400, 'Tệp rỗng hoặc sai định dạng. Hỗ trợ PDF, ảnh PNG/JPEG, ZIP, DOCX, PPTX, XLSX và TXT/CSV UTF-8.', 'VALIDATION');
  }
  return { name, data };
}

router.use(['/materials', '/announcements', '/homerooms/:id/announcements'], authenticate, (req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});

router.get('/materials', asyncHandler(async (req, res) => {
  const input = parse(z.strictObject({ classId: id.optional() }), req.query);
  res.json(await learning.list(req.user, input));
}));

router.post('/materials', allow('TEACHER', 'ADMIN'), upload(50), asyncHandler(async (req, res) => {
  parse(empty, req.query);
  const input = parse(material, req.body);
  const file = attachment(req.file);
  if (!input.url && !file) throw new HttpError(400, 'Vui lòng chọn tệp hoặc nhập liên kết.', 'VALIDATION');
  res.status(201).json(await learning.publish(req.user, { ...input, url: input.url || null }, file));
}));

router.get('/homerooms/:id/announcements', asyncHandler(async (req, res) => {
  parse(empty, req.query);
  res.json(await learning.list(req.user, { homeroomId: parse(id, req.params.id) }));
}));

router.post('/homerooms/:id/announcements', allow('TEACHER'), upload(10), asyncHandler(async (req, res) => {
  parse(empty, req.query);
  const input = { homeroomId: parse(id, req.params.id), ...parse(announcement, req.body) };
  res.status(201).json(await learning.publish(req.user, input, attachment(req.file)));
}));

for (const path of ['materials', 'announcements']) {
  router.get('/' + path + '/:id/file', asyncHandler(async (req, res) => {
    parse(empty, req.query);
    const file = await learning.download(req.user, parse(id, req.params.id), path === 'announcements');
    res.attachment(file.fileName).type('application/octet-stream').set('Content-Length', String(file.fileSize));
    await pipeline(file.stream(), res);
  }));
}

module.exports = router;
