const test = require('node:test');
const assert = require('node:assert/strict');
const { Ctx } = require('./helpers');

test('API sẵn sàng khi chưa cần PostgreSQL', async t => {
  const ctx = await Ctx.start(t);
  const res = await ctx.request('/health');
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true });
});

test('Trả lỗi JSON cho đường dẫn không tồn tại', async t => {
  const ctx = await Ctx.start(t);
  const res = await ctx.request('/missing');
  assert.equal(res.status, 404);
  assert.equal((await res.json()).code, 'NOT_FOUND');
});
