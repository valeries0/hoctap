const test = require('node:test');
const assert = require('node:assert/strict');
const { Ctx } = require('./helpers');

test('Trả trạng thái sẵn sàng cho health và kết nối PostgreSQL', async (t) => {
  const ctx = await Ctx.start(t);

  const healthRes = await ctx.request('/health');
  assert.equal(healthRes.status, 200);
  assert.deepEqual(await healthRes.json(), { ok: true });

  const dbRes = await ctx.request('/health/db');
  assert.equal(dbRes.status, 200);
  assert.deepEqual(await dbRes.json(), { ok: true });
});

test('Trả lỗi JSON 404 cho đường dẫn không tồn tại', async (t) => {
  const ctx = await Ctx.start(t);
  const res = await ctx.request('/khong-ton-tai');
  assert.equal(res.status, 404);
  const body = await res.json();
  assert.equal(body.code, 'NOT_FOUND');
  assert.equal(typeof body.message, 'string');
  assert.ok(body.message.length > 0);
});

test('Từ chối JSON hỏng với mã 400 VALIDATION', async (t) => {
  const ctx = await Ctx.start(t);
  const res = await ctx.request('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{bad-json',
  });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(body.code, 'VALIDATION');
});

test('Chặn truy cập endpoint cần xác thực khi thiếu hoặc sai Bearer token', async (t) => {
  const ctx = await Ctx.start(t);

  const noAuthMe = await ctx.request('/me');
  assert.equal(noAuthMe.status, 401);
  assert.equal((await noAuthMe.json()).code, 'UNAUTHENTICATED');

  const badBearer = await ctx.request('/me', {
    headers: { Authorization: 'Bearer khong-hop-le' },
  });
  assert.equal(badBearer.status, 401);
  assert.equal((await badBearer.json()).code, 'UNAUTHENTICATED');

  const noAuthAdmin = await ctx.request('/admin/users');
  assert.equal(noAuthAdmin.status, 401);
  assert.equal((await noAuthAdmin.json()).code, 'UNAUTHENTICATED');
});
