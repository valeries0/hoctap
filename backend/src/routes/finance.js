const express = require('express');
const { z } = require('zod');
const { asyncHandler, parse } = require('../utils/http');
const { authenticate, allow } = require('../middlewares/auth');
const service = require('../services/finance');

const router = express.Router();
const empty = z.strictObject({});
const term = z.strictObject({ academicYear: z.string().min(1).max(20), semester: z.string().min(1).max(30) });
const price = z.strictObject({ rate: z.int().positive().max(100000000) });

function route(method, path, role, schema, action) {
  router[method](path, authenticate, allow(role), asyncHandler(async (req, res) => {
    parse(empty, req.query);
    const body = parse(schema, req.body);
    res.json(await action(req.user, body, req.params));
  }));
}

route('get', '/finance', 'STUDENT', empty, service.studentReport);
route('get', '/admin/finance', 'ADMIN', empty, service.adminReport);
route('put', '/admin/finance', 'ADMIN', price, (user, body) => service.changeRate(user, body.rate));
route('post', '/finance', 'STUDENT', term, service.start);
for (const action of ['pay', 'cancel']) {
  route('post', '/finance/:id/' + action, 'STUDENT', empty,
    (user, body, params) => service.finish(user, parse(z.uuid(), params.id), action === 'pay'));
}

module.exports = router;
