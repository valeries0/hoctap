const express = require('express');
const { z } = require('zod');
const { asyncHandler, parse } = require('../utils/http');
const { authenticate, allow } = require('../middlewares/auth');
const attendance = require('../services/attendance');
const { uuid, version } = require('../schemas/classes');

const router = express.Router();
const emptySchema = z.strictObject({});
const teacher = allow('TEACHER');
const student = allow('STUDENT');

const normalizedUuid = uuid.transform((value) => value.toLowerCase());
const classParams = z.strictObject({ id: normalizedUuid });
const sessionParams = z.strictObject({
  id: normalizedUuid,
  sessionId: normalizedUuid,
});
const dateSchema = z.string().trim().pipe(z.iso.date('Ngày buổi học phải hợp lệ và có dạng YYYY-MM-DD.'));
const attendanceStatusSchema = z.enum(['PRESENT', 'ABSENT', 'EXCUSED'], {
  error: 'Trạng thái điểm danh phải là PRESENT, ABSENT hoặc EXCUSED.',
});

const createSessionSchema = z.strictObject({
  date: dateSchema,
});

const attendanceEntrySchema = z.strictObject({
  enrollmentId: normalizedUuid,
  status: attendanceStatusSchema,
});

const saveAttendanceSchema = z.strictObject({
  version,
  entries: z.array(attendanceEntrySchema).min(1).max(10000).superRefine((entries, ctx) => {
    const seen = new Set();
    entries.forEach((entry, index) => {
      if (seen.has(entry.enrollmentId)) {
        ctx.addIssue({
          code: 'custom',
          path: [index, 'enrollmentId'],
          message: 'Danh sách điểm danh không được trùng mã đăng ký.',
        });
        return;
      }
      seen.add(entry.enrollmentId);
    });
  }),
});

function parseRequest(req, { params = emptySchema, query = emptySchema, body = emptySchema } = {}) {
  return {
    params: parse(params, req.params),
    query: parse(query, req.query),
    body: parse(body, req.body),
  };
}

router.get('/classes/:id/sessions', authenticate, teacher, asyncHandler(async (req, res) => {
  const { params } = parseRequest(req, { params: classParams });
  res.json(await attendance.listSessions(req.user, params.id));
}));

router.post('/classes/:id/sessions', authenticate, teacher, asyncHandler(async (req, res) => {
  const { params, body } = parseRequest(req, { params: classParams, body: createSessionSchema });
  res.status(201).json(await attendance.createSession(req.user, params.id, body));
}));

router.get('/classes/:id/sessions/:sessionId/attendance', authenticate, teacher, asyncHandler(async (req, res) => {
  const { params } = parseRequest(req, { params: sessionParams });
  res.json(await attendance.readAttendance(req.user, params.id, params.sessionId));
}));

router.put('/classes/:id/sessions/:sessionId/attendance', authenticate, teacher, asyncHandler(async (req, res) => {
  const { params, body } = parseRequest(req, { params: sessionParams, body: saveAttendanceSchema });
  res.json(await attendance.saveAttendance(req.user, params.id, params.sessionId, body));
}));

router.get('/classes/:id/my-attendance', authenticate, student, asyncHandler(async (req, res) => {
  const { params } = parseRequest(req, { params: classParams });
  res.json(await attendance.myAttendance(req.user, params.id));
}));

module.exports = router;
