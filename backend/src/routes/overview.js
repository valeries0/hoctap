const express = require('express');
const { z } = require('zod');
const { asyncHandler, parse } = require('../utils/http');
const { authenticate, allow } = require('../middlewares/auth');
const timetable = require('../services/timetable');
const dashboard = require('../services/dashboard');
const { termQuery } = require('../schemas/classes');

const router = express.Router();
const emptySchema = z.strictObject({});
const timetableRoles = allow('STUDENT', 'TEACHER');
const member = allow('STUDENT', 'TEACHER', 'ADMIN');

const mondayDate = z
  .string()
  .trim()
  .pipe(z.iso.date('Ngày bắt đầu tuần phải hợp lệ và có dạng YYYY-MM-DD.'))
  .refine((value) => {
    const time = Date.parse(`${value}T00:00:00.000Z`);
    return Number.isFinite(time) && new Date(time).getUTCDay() === 1;
  }, 'Ngày bắt đầu tuần phải là thứ hai.');

const timetableQuery = termQuery.extend({
  weekStart: mondayDate.optional(),
});

function parseRequest(req, { params = emptySchema, query = emptySchema, body = emptySchema } = {}) {
  return {
    params: parse(params, req.params),
    query: parse(query, req.query),
    body: parse(body, req.body),
  };
}

router.get('/timetable', authenticate, timetableRoles, asyncHandler(async (req, res) => {
  const { query } = parseRequest(req, { query: timetableQuery });
  res.json(await timetable.getTimetable(req.user, query));
}));

router.get('/dashboard', authenticate, member, asyncHandler(async (req, res) => {
  const querySchema = req.user.role === 'STUDENT' ? emptySchema : termQuery;
  const { query } = parseRequest(req, { query: querySchema });
  res.json(await dashboard.getDashboard(req.user, query));
}));

module.exports = router;
