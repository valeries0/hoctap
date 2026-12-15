const express = require('express');
const { z } = require('zod');
const { asyncHandler, parse } = require('../utils/http');
const { authenticate } = require('../middlewares/auth');
const auth = require('../services/auth');
const {
  registerSchema,
  loginSchema,
  updateMeSchema,
  updateProfileSchema,
  changePasswordSchema,
  passwordSchema,
} = require('../schemas/users');

const router = express.Router();
const emptySchema = z.strictObject({});

function parseRequest(req, bodySchema = emptySchema) {
  parse(emptySchema, req.params);
  parse(emptySchema, req.query);
  return parse(bodySchema, req.body);
}

router.post('/auth/reset-password', asyncHandler(async (req, res) => {
  const input = parseRequest(req, z.strictObject({
    token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
    newPassword: passwordSchema,
  }));
  res.set('Cache-Control', 'no-store').json(await auth.resetPassword(input));
}));

router.post('/auth/register', asyncHandler(async (req, res) => {
  const input = parseRequest(req, registerSchema);
  res.status(201).json(await auth.register(input));
}));

router.post('/auth/login', asyncHandler(async (req, res) => {
  const input = parseRequest(req, loginSchema);
  const result = await auth.login(input);
  res.set('Cache-Control', 'no-store').status(result.challenge ? 409 : 200).json(result);
}));

router.post('/auth/replace-session', asyncHandler(async (req, res) => {
  const input = parseRequest(req, z.strictObject({ challenge: z.string().min(1).max(1024) }));
  res.set('Cache-Control', 'no-store').json(await auth.replaceSession(input));
}));

router.get('/auth/session', authenticate, (req, res) => res.set('Cache-Control', 'no-store').sendStatus(204));

router.post('/auth/logout', authenticate, asyncHandler(async (req, res) => {
  parseRequest(req);
  res.json(await auth.logout(req.user));
}));

router.get('/me', authenticate, asyncHandler(async (req, res) => {
  parseRequest(req);
  res.json(await auth.getMe(req.user));
}));

router.patch('/me', authenticate, asyncHandler(async (req, res) => {
  const input = parseRequest(req, updateMeSchema);
  res.json(await auth.updateMe(req.user, input));
}));

router.get('/me/profile', authenticate, asyncHandler(async (req, res) => {
  parseRequest(req);
  res.set('Cache-Control', 'no-store').json(await auth.privateProfile(req.user));
}));

router.patch('/me/profile', authenticate, asyncHandler(async (req, res) => {
  const input = parseRequest(req, updateProfileSchema);
  res.set('Cache-Control', 'no-store').json(await auth.privateProfile(req.user, input));
}));

router.put('/me/password', authenticate, asyncHandler(async (req, res) => {
  const input = parseRequest(req, changePasswordSchema);
  res.json(await auth.changePassword(req.user, input));
}));

module.exports = router;
