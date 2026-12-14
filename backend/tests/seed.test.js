const test = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { Ctx } = require('./helpers');
const { seed } = require('../prisma/seed');

test('Seed chạy lại không nhân bản, không ghi đè và khớp dashboard sinh viên', async t => {
  const ctx = await Ctx.start(t);
  const fx = await ctx.fixture(t);
  const { prisma } = fx;
  const namespace = 'QA' + randomBytes(7).toString('hex').toUpperCase();
  const password = randomBytes(16).toString('base64url');
  const outsider = () => prisma.user.findUniqueOrThrow({ where: { id: fx.student.id } });
  const before = await outsider();
  const first = await seed({ namespace, password, prisma });
  first.ids.users.forEach(fx.trackUser);
  first.ids.classes.forEach(fx.trackClass);
  for (const [key, ids] of Object.entries(first.ids)) {
    assert.ok(ids.length > 0, key);
    assert.equal(first.created[key], ids.length, key);
  }
  const student = first.accounts.students[0];
  await prisma.user.update({ where: { id: student.id }, data: { fullName: 'Sinh viên đã sửa' } });
  const second = await seed({ namespace, password, prisma });
  assert.deepEqual(second.ids, first.ids);
  for (const count of Object.values(second.created)) assert.equal(count, 0);
  assert.deepEqual(await outsider(), before);
  const { user, token } = await fx.login({ email: student.email, password });
  assert.equal(user.id, student.id);
  assert.equal(user.fullName, 'Sinh viên đã sửa');
  const res = await fx.request('/dashboard', { token });
  assert.equal(res.status, 200);
  const dashboard = await res.json();
  const active = await prisma.enrollment.findMany({
    where: { studentId: student.id, withdrawnAt: null },
  });
  assert.ok(active.length > 0);
  assert.deepEqual(dashboard.classes.map(c => c.id).sort(), active.map(e => e.classId).sort());
  const courses = await prisma.courseClass.findMany({ where: { id: { in: first.ids.classes } } });
  assert.equal(courses.length, first.ids.classes.length);
  assert.ok(courses.some(c => c.isOpen) && courses.some(c => !c.isOpen));
  assert.ok(new Set(courses.map(c => c.semester + c.academicYear)).size > 1);
  const results = await prisma.publicationResult.findMany({
    where: { id: { in: first.ids.publicationResults } },
  });
  assert.equal(results.length, first.ids.publicationResults.length);
  assert.ok(results.some(r => r.finalScore === null));
  assert.ok(results.some(r => r.passed) && results.some(r => r.passed === false));
});
