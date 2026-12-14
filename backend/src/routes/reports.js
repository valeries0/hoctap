const express = require('express');
const { z } = require('zod');
const { asyncHandler, parse } = require('../utils/http');
const { authenticate, allow } = require('../middlewares/auth');
const reports = require('../services/reports');
const { uuid } = require('../schemas/classes');

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const router = express.Router();
const emptySchema = z.strictObject({});
const teacher = allow('TEACHER');
const classParams = z.strictObject({
  id: uuid.transform((value) => value.toLowerCase()),
});

function parseRequest(req, { params = emptySchema, query = emptySchema, body = emptySchema } = {}) {
  return {
    params: parse(params, req.params),
    query: parse(query, req.query),
    body: parse(body, req.body),
  };
}

function safeExcelFilename(id) {
  const safe = String(id).replace(/[^A-Za-z0-9._-]/g, '');
  return `grades-${safe || 'class'}.xlsx`;
}

router.get('/classes/:id/stats', authenticate, teacher, asyncHandler(async (req, res) => {
  const { params } = parseRequest(req, { params: classParams });
  res.json(await reports.getStats(req.user, params.id));
}));

router.get('/classes/:id/grades.xlsx', authenticate, teacher, asyncHandler(async (req, res) => {
  const { params } = parseRequest(req, { params: classParams });
  const buffer = await reports.exportGrades(req.user, params.id);
  const filename = safeExcelFilename(params.id);
  res.setHeader('Content-Type', XLSX_MIME);
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).send(buffer);
}));

module.exports = router;
