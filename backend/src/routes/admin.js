const express = require('express');
const { z } = require('zod');
const { asyncHandler, parse } = require('../utils/http');
const { authenticate, allow } = require('../middlewares/auth');
const admin = require('../services/admin');
const { uuid } = require('../schemas/classes');
const {
  createUserSchema,
  updateUserSchema,
  listUsersQuerySchema,
} = require('../schemas/users');

const router = express.Router();
const emptySchema = z.strictObject({});
const adminOnly = allow('ADMIN');
const adminParams = z.strictObject({ id: uuid });
const assignTeacherSchema = z.strictObject({ teacherId: uuid });

function parseRequest(req, { params = emptySchema, query = emptySchema, body = emptySchema } = {}) {
  return {
    params: parse(params, req.params),
    query: parse(query, req.query),
    body: parse(body, req.body),
  };
}

router.get('/admin/users', authenticate, adminOnly, asyncHandler(async (req, res) => {
  const { query } = parseRequest(req, { query: listUsersQuerySchema });
  res.json(await admin.listUsers(req.user, query));
}));

router.post('/admin/users', authenticate, adminOnly, asyncHandler(async (req, res) => {
  const { body } = parseRequest(req, { body: createUserSchema });
  res.status(201).json(await admin.createUser(req.user, body));
}));

router.post('/admin/users/:id/password-reset', authenticate, adminOnly, asyncHandler(async (req, res) => {
  const { params } = parseRequest(req, { params: adminParams });
  res.set('Cache-Control', 'no-store').json(await admin.issueReset(req.user, params.id));
}));

router.patch('/admin/users/:id', authenticate, adminOnly, asyncHandler(async (req, res) => {
  const { params, body } = parseRequest(req, { params: adminParams, body: updateUserSchema });
  res.json(await admin.updateUser(req.user, params.id, body));
}));

router.put('/admin/classes/:id/teacher', authenticate, adminOnly, asyncHandler(async (req, res) => {
  const { params, body } = parseRequest(req, { params: adminParams, body: assignTeacherSchema });
  res.json(await admin.assignTeacher(req.user, params.id, body.teacherId));
}));

module.exports = router;
