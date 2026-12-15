const router = require('express').Router();
const { z } = require('zod');
const { asyncHandler, parse } = require('../utils/http');
const { authenticate, allow } = require('../middlewares/auth');
const { uuid, termQuery } = require('../schemas/classes');
const { progress, recognition } = require('../services/progress');
const recognitionPdf = require('../services/recognitionPdf');

const selection = z.union([z.strictObject({ classId: uuid }), termQuery.required()]);
router.get('/progress', authenticate, allow('STUDENT'), asyncHandler(async (req, res) => {
  res.json(await progress(req.user));
}));
router.get('/progress/recognition', authenticate, allow('STUDENT'), asyncHandler(async (req, res) => {
  const data = await recognition(req.user, parse(selection, req.query));
  const pdf = await recognitionPdf(data);
  res.set('Cache-Control', 'private, no-store').attachment('ket-qua.pdf').send(pdf);
}));
router.get('/progress/advisees/:id', authenticate, allow('TEACHER'), asyncHandler(async (req, res) => {
  res.json(await progress(req.user, parse(uuid, req.params.id)));
}));
module.exports = router;
