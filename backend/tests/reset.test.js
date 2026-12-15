const test = require('node:test');
const assert = require('node:assert/strict');
const { Ctx } = require('./helpers');

test('Chỉ quản trị cấp liên kết, dùng một lần kể cả khi gửi đồng thời và thu hồi phiên', async t => {
  const ctx = await Ctx.start(t);
  const fx = await ctx.fixture(t);
  const admin = await fx.login(fx.admin);
  const student = await fx.login(fx.student);
  const issue = (account, token = admin.token) => fx.request('/admin/users/' + account.id + '/password-reset', {
    method: 'POST', token, body: {},
  });
  const reset = (token, newPassword = 'MatKhauMoi@1') => fx.request('/auth/reset-password', {
    method: 'POST', body: { token, newPassword },
  });
  assert.equal((await issue(fx.teacher, student.token)).status, 403);
  assert.equal((await issue(fx.admin)).status, 409);

  const first = await (await issue(fx.student)).json();
  const second = await issue(fx.student);
  assert.equal(second.status, 200);
  assert.equal(second.headers.get('cache-control'), 'no-store');
  const { token } = await second.json();
  const list = await (await fx.request('/admin/users?q=' + fx.student.code, { token: admin.token })).json();
  assert.ok(Object.hasOwn(list.items[0], 'phone'));
  assert.ok(!Object.hasOwn(list.items[0], 'resetHash'));
  assert.equal((await reset(first.token)).status, 400);
  assert.equal((await reset(token, 'short')).status, 400);
  const responses = await Promise.all([reset(token), reset(token)]);
  assert.deepEqual(responses.map(r => r.status).sort(), [200, 400]);
  assert.equal((await reset(token)).status, 400);
  assert.equal((await fx.request('/me', { token: student.token })).status, 401);
  await fx.login({ ...fx.student, password: 'MatKhauMoi@1' });

  const teacher = await (await issue(fx.teacher)).json();
  await fx.prisma.user.update({ where: { id: fx.teacher.id }, data: { resetExpiresAt: new Date(0) } });
  assert.equal((await reset(teacher.token)).status, 400);
  const latest = await (await issue(fx.teacher)).json();
  for (const locked of [true, false]) {
    const response = await fx.request('/admin/users/' + fx.teacher.id, {
      method: 'PATCH', token: admin.token, body: { locked },
    });
    assert.equal(response.status, 200);
  }
  assert.equal((await reset(latest.token)).status, 400);
});
