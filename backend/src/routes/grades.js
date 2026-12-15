const express = require('express');
const { z } = require('zod');
const { HttpError, asyncHandler, parse } = require('../utils/http');
const { authenticate, allow } = require('../middlewares/auth');
const grades = require('../services/grades');
const publications = require('../services/publications');
const { toScaledInt } = require('../services/gradeMath');
const { uuid, version } = require('../schemas/classes');

const router = express.Router();
const emptySchema = z.strictObject({});
const teacher = allow('TEACHER');
const student = allow('STUDENT');

const TOTAL_WEIGHT_SCALED = 10000;
const MAX_SCORE_SCALED = 1000;

const normalizedUuid = uuid.transform((value) => value.toLowerCase());
const classParams = z.strictObject({ id: normalizedUuid });

function foldName(value) {
  return value.trim().normalize('NFC').toLocaleLowerCase('vi');
}

const weightSchema = z
  .number({ error: 'Trọng số phải là số hữu hạn.' })
  .refine((value) => Number.isFinite(value), 'Trọng số phải là số hữu hạn.')
  .refine((value) => toScaledInt(value, 2) !== null, 'Trọng số chỉ được có tối đa hai chữ số thập phân.')
  .refine((value) => {
    const scaled = toScaledInt(value, 2);
    return scaled !== null && scaled > 0 && scaled <= TOTAL_WEIGHT_SCALED;
  }, 'Trọng số phải lớn hơn 0 và không vượt quá 100.');

const scoreValueSchema = z
  .number({ error: 'Điểm phải là số hữu hạn hoặc null.' })
  .refine((value) => Number.isFinite(value), 'Điểm phải là số hữu hạn.')
  .refine((value) => toScaledInt(value, 2) !== null, 'Điểm chỉ được có tối đa hai chữ số thập phân.')
  .refine((value) => {
    const scaled = toScaledInt(value, 2);
    return scaled !== null && scaled >= 0 && scaled <= MAX_SCORE_SCALED;
  }, 'Điểm phải nằm trong khoảng từ 0 đến 10.')
  .nullable();

const componentInputSchema = z.strictObject({
  id: normalizedUuid.optional(),
  name: z.string().trim().min(1).max(80),
  weight: weightSchema,
});

const saveComponentsSchema = z.strictObject({
  version,
  components: z.array(componentInputSchema).min(1).max(50).superRefine((components, ctx) => {
    const seenIds = new Set();
    const seenNames = new Set();
    components.forEach((component, index) => {
      if (component.id !== undefined) {
        if (seenIds.has(component.id)) {
          ctx.addIssue({
            code: 'custom',
            path: [index, 'id'],
            message: 'Danh sách thành phần điểm chứa mã bị trùng.',
          });
        } else {
          seenIds.add(component.id);
        }
      }
      const folded = foldName(component.name);
      if (seenNames.has(folded)) {
        ctx.addIssue({
          code: 'custom',
          path: [index, 'name'],
          message: 'Tên các thành phần điểm không được trùng nhau.',
        });
      } else {
        seenNames.add(folded);
      }
    });
  }),
});

const scoreEntrySchema = z.strictObject({
  enrollmentId: normalizedUuid,
  componentId: normalizedUuid,
  value: scoreValueSchema,
});

const saveScoresSchema = z.strictObject({
  version,
  entries: z.array(scoreEntrySchema).min(1).max(10000).superRefine((entries, ctx) => {
    const seen = new Set();
    entries.forEach((entry, index) => {
      const key = `${entry.enrollmentId}:${entry.componentId}`;
      if (seen.has(key)) {
        ctx.addIssue({
          code: 'custom',
          path: [index],
          message: 'Danh sách điểm chứa cặp sinh viên và thành phần bị trùng.',
        });
        return;
      }
      seen.add(key);
    });
  }),
});

const publishSchema = z.strictObject({
  version,
});

function assertWeightTotal(components) {
  let totalScaled = 0;
  for (const component of components) {
    totalScaled += toScaledInt(component.weight, 2);
  }
  if (totalScaled !== TOTAL_WEIGHT_SCALED) {
    throw new HttpError(400, 'Tổng trọng số các thành phần điểm phải đúng bằng 100%.', 'WEIGHT_TOTAL');
  }
}

function parseRequest(req, { params = emptySchema, query = emptySchema, body = emptySchema } = {}) {
  return {
    params: parse(params, req.params),
    query: parse(query, req.query),
    body: parse(body, req.body),
  };
}

router.get('/classes/:id/grades', authenticate, teacher, asyncHandler(async (req, res) => {
  const { params } = parseRequest(req, { params: classParams });
  res.json(await grades.getGrades(req.user, params.id));
}));

router.put('/classes/:id/components', authenticate, teacher, asyncHandler(async (req, res) => {
  const { params, body } = parseRequest(req, { params: classParams, body: saveComponentsSchema });
  assertWeightTotal(body.components);
  res.json(await grades.setComponents(req.user, params.id, body));
}));

router.put('/classes/:id/scores', authenticate, teacher, asyncHandler(async (req, res) => {
  const { params, body } = parseRequest(req, { params: classParams, body: saveScoresSchema });
  res.json(await grades.saveScores(req.user, params.id, body));
}));

router.put('/classes/:id/publication-schedule', authenticate, teacher, asyncHandler(async (req, res) => {
  const { params, body } = parseRequest(req, {
    params: classParams,
    body: z.strictObject({ version, scheduledAt: z.iso.datetime({ offset: true }).nullable() }),
  });
  res.json(await publications.schedule(req.user, params.id, body));
}));

router.post('/classes/:id/publications', authenticate, teacher, asyncHandler(async (req, res) => {
  const { params, body } = parseRequest(req, { params: classParams, body: publishSchema });
  const outcome = await publications.publish(req.user, params.id, body);
  res.status(outcome.created ? 201 : 200).json(outcome.publication);
}));

router.get('/classes/:id/results', authenticate, student, asyncHandler(async (req, res) => {
  const { params } = parseRequest(req, { params: classParams });
  res.json(await publications.getResults(req.user, params.id));
}));

module.exports = router;
