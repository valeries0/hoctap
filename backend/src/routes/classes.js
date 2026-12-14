const express = require('express');
const { z } = require('zod');
const { asyncHandler, parse } = require('../utils/http');
const { authenticate, allow } = require('../middlewares/auth');
const classes = require('../services/classes');
const enrollments = require('../services/enrollments');
const {
  classParams,
  classQuery,
  createClassSchema,
  registrationSchema,
} = require('../schemas/classes');

const router = express.Router();
const emptySchema = z.strictObject({});
const teacher = allow('TEACHER');
const student = allow('STUDENT');
const member = allow('STUDENT', 'TEACHER', 'ADMIN');

function parseRequest(req, { params = emptySchema, query = emptySchema, body = emptySchema } = {}) {
  return {
    params: parse(params, req.params),
    query: parse(query, req.query),
    body: parse(body, req.body),
  };
}

router.get('/classes', authenticate, member, asyncHandler(async (req, res) => {
  const { query } = parseRequest(req, { query: classQuery });
  res.json(await classes.listClasses(req.user, query));
}));

router.post('/classes', authenticate, teacher, asyncHandler(async (req, res) => {
  const { body } = parseRequest(req, { body: createClassSchema });
  res.status(201).json(await classes.createClass(req.user, body));
}));

router.put('/classes/:id/registration', authenticate, teacher, asyncHandler(async (req, res) => {
  const { params, body } = parseRequest(req, { params: classParams, body: registrationSchema });
  res.json(await classes.setRegistration(req.user, params.id, body.isOpen));
}));

router.post('/classes/:id/enrollment', authenticate, student, asyncHandler(async (req, res) => {
  const { params } = parseRequest(req, { params: classParams });
  res.status(201).json(await enrollments.enroll(req.user, params.id));
}));

router.delete('/classes/:id/enrollment', authenticate, student, asyncHandler(async (req, res) => {
  const { params } = parseRequest(req, { params: classParams });
  res.json(await enrollments.withdraw(req.user, params.id));
}));

router.get('/classes/:id/students', authenticate, teacher, asyncHandler(async (req, res) => {
  const { params } = parseRequest(req, { params: classParams });
  res.json(await classes.listStudents(req.user, params.id));
}));

router.get('/classes/:id', authenticate, member, asyncHandler(async (req, res) => {
  const { params } = parseRequest(req, { params: classParams });
  res.json(await classes.getClass(req.user, params.id));
}));

module.exports = router;
