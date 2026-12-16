const router = require('express').Router();
const { z } = require('zod');
const { asyncHandler, parse } = require('../utils/http');
const { authenticate, allow } = require('../middlewares/auth');
const exams = require('../services/exams');

const input = z.strictObject({
  classId: z.uuid(),
  date: z.iso.date(),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Giờ thi không hợp lệ.'),
  method: z.enum(['Vấn đáp', 'Tiểu luận', 'Tự luận', 'Thực hành']),
  room: z.string().trim().toUpperCase().regex(/^\d{3}-A[1-3]$/, 'Phòng thi cần có dạng 123-A1, 123-A2 hoặc 123-A3.'),
});
router.get('/exams', authenticate, allow('STUDENT', 'TEACHER'), asyncHandler(async (req, res) => {
  res.json(await exams.list(req.user));
}));
router.post('/exams', authenticate, allow('TEACHER'), asyncHandler(async (req, res) => {
  res.status(201).json(await exams.create(req.user, parse(input, req.body)));
}));
module.exports = router;
