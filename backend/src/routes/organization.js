const router = require('express').Router();
const { z } = require('zod');
const { asyncHandler, parse } = require('../utils/http');
const { authenticate, allow } = require('../middlewares/auth');
const org = require('../services/organization');
const { uuid } = require('../schemas/classes');

const admin = allow('ADMIN');
const code = z.string().trim().regex(/^[\w.-]{1,40}$/, 'Mã gồm 1–40 chữ cái không dấu, số hoặc dấu . _ -').toUpperCase();
const unit = { code, name: z.string().trim().min(1).max(150) };
const totalCredits = z.number().int().positive();
const room = z.strictObject({ code, cohort: z.string().trim().min(1).max(40), majorId: uuid, advisorId: uuid });
const user = z.union([
  z.strictObject({
    facultyId: uuid,
    departmentIds: z.array(uuid.transform(id => id.toLowerCase())).refine(ids => new Set(ids).size === ids.length, 'Bộ môn bị trùng.'),
  }),
  z.strictObject({ majorId: uuid, homeroomId: uuid.nullable() }),
]);

router.get('/academic-catalog', asyncHandler(async (req, res) => res.json(await org.catalog())));
router.get('/me/organization', authenticate, asyncHandler(async (req, res) => res.json(await org.myOrganization(req.user))));
router.get('/homerooms', authenticate, asyncHandler(async (req, res) => res.json(await org.homerooms(req.user))));
router.get('/organization', authenticate, admin, asyncHandler(async (req, res) => res.json(await org.organization(req.user))));

for (const [path, model] of Object.entries({ faculties: 'faculty', majors: 'major', departments: 'department' })) {
  const schema = z.strictObject(model === 'faculty' ? unit : {
    ...unit, facultyId: uuid, ...(model === 'major' && { totalCredits: totalCredits.optional() }),
  });
  router.post('/organization/' + path, authenticate, admin, asyncHandler(async (req, res) => {
    res.status(201).json(await org.createUnit(req.user, model, parse(schema, req.body)));
  }));
}
router.post('/organization/homerooms', authenticate, admin, asyncHandler(async (req, res) => {
  res.status(201).json(await org.saveRoom(req.user, null, parse(room, req.body)));
}));
for (const [path, schema, save] of [
  ['majors', z.strictObject({ totalCredits }), org.updateCredits],
  ['homerooms', room, org.saveRoom],
  ['users', user, org.assignUser],
  ['classes', z.strictObject({ departmentId: uuid }), org.assignClass],
]) {
  router.put('/organization/' + path + '/:id', authenticate, admin, asyncHandler(async (req, res) => {
    res.json(await save(req.user, parse(uuid, req.params.id), parse(schema, req.body)));
  }));
}
module.exports = router;
