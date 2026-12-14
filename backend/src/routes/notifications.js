const express = require('express');
const { z } = require('zod');
const { asyncHandler, parse } = require('../utils/http');
const { authenticate, allow } = require('../middlewares/auth');
const notifications = require('../services/notifications');
const { uuid } = require('../schemas/classes');

const router = express.Router();
const emptySchema = z.strictObject({});
const member = allow('STUDENT', 'TEACHER', 'ADMIN');
const notificationParams = z.strictObject({
  id: uuid.transform((value) => value.toLowerCase()),
});

function parseRequest(req, { params = emptySchema, query = emptySchema, body = emptySchema } = {}) {
  return {
    params: parse(params, req.params),
    query: parse(query, req.query),
    body: parse(body, req.body),
  };
}

router.get('/notifications', authenticate, member, asyncHandler(async (req, res) => {
  parseRequest(req);
  res.json(await notifications.listNotifications(req.user));
}));

router.put('/notifications/:id/read', authenticate, member, asyncHandler(async (req, res) => {
  const { params } = parseRequest(req, { params: notificationParams });
  res.json(await notifications.markRead(req.user, params.id));
}));

module.exports = router;
