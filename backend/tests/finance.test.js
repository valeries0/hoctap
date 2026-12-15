const test = require('node:test');
const assert = require('node:assert/strict');
const { Ctx } = require('./helpers');

test('Học phí, phân quyền, thay đổi đơn giá, thu đồng thời, đăng ký bổ sung', async t => {
  const fx = await (await Ctx.start(t)).fixture(t);
  const student = (await fx.login(fx.student)).token;
  const other = (await fx.login(await fx.createUser('STUDENT'))).token;
  const admin = (await fx.login(fx.admin)).token;
  const request = (url, method = 'GET', body, token = student) => fx.request(url, { method, token, body });
  const report = async () => (await request('/finance')).json();
  const { rate } = await report();
  const term = { academicYear: '2026-2027', semester: fx.namespace };
  const course = await fx.createClass({ ...term, credits: 2, isOpen: true });
  const enroll = id => request('/classes/' + id + '/enrollment', 'POST');
  assert.equal((await enroll(course.id)).status, 201);
  assert.equal((await report()).terms[0].due, rate * 2);
  const start = async () => (await request('/finance', 'POST', term)).json();
  const act = (id, action, token) => request('/finance/' + id + '/' + action, 'POST', {}, token);
  const price = (value, token) => request('/admin/finance', 'PUT', { rate: value }, token);
  assert.equal((await price(1000, student)).status, 403);
  assert.equal((await price(0, admin)).status, 400);
  const order = await start();
  assert.equal(order.id, (await start()).id);
  assert.equal((await act(order.id, 'pay', other)).status, 404);
  assert.equal((await act(order.id, 'cancel')).status, 200);
  assert.equal((await act(order.id, 'pay')).status, 409);
  const { id } = await start();
  const responses = await Promise.all([act(id, 'pay'), act(id, 'pay')]);
  assert.deepEqual(responses.map(r => r.status).sort(), [200, 409]);
  assert.equal((await act(id, 'cancel')).status, 409);
  assert.equal((await report()).terms[0].due, 0);
  const extra = await fx.createClass({ ...term, credits: 3, isOpen: true, slots: [{ weekday: 2, start: '10:00', end: '11:00' }] });
  assert.equal((await enroll(extra.id)).status, 201);
  const next = await start();
  assert.equal(next.amount, 3 * rate);
  try {
    assert.equal((await price(900001, admin)).status, 200);
    assert.equal((await act(next.id, 'pay')).status, 409);
    const stats = await (await request('/admin/finance', 'GET', undefined, admin)).json();
    const entry = stats.terms.find(row => row.semester === term.semester);
    assert.equal(entry.paid, 2 * rate);
    assert.equal(entry.due, 3 * 900001);
  } finally {
    await price(rate, admin);
  }
});
