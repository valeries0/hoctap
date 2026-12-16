'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Ctx } = require('./helpers');

test('Lịch thi chỉ cho thành viên, phân đợt đồng thời, loại sinh viên đã rút', async (t) => {
  const fx = await (await Ctx.start(t)).fixture(t);
  const { token } = await fx.login(fx.teacher);
  const cls = await fx.createClass({ endsOn: '2026-12-31' });
  const classId = cls.id;
  await fx.prisma.enrollment.create({
    data: { classId, studentId: fx.student.id }
  });
  const body = { classId, date: '2027-01-05', time: '08:15', room: '123-A1', method: 'Vấn đáp' };

  const res = await fx.request('/exams', { method: 'POST', token, body });
  assert.equal(res.status, 201);
  const created = await res.json();
  assert.equal(created.round, 1);
  assert.equal(created.studentCount, 1);
  assert.equal(created.date, '2027-01-05');

  for (const bad of [
    { ...body, date: 'bad' },
    { ...body, time: '25:00' },
    { ...body, method: 'Nope' },
    { ...body, room: '' },
    { ...body, studentCount: 5 }
  ]) {
    const r = await fx.request('/exams', { method: 'POST', token, body: bad });
    assert.equal(r.status, 400);
  }
  const eqEnds = await fx.request('/exams', {
    method: 'POST', token, body: { ...body, date: '2026-12-31' }
  });
  assert.equal(eqEnds.status, 400);

  const student = await fx.login(fx.student);
  const otherTeacher = await fx.createUser('TEACHER');
  const { token: otherTok } = await fx.login(otherTeacher);
  for (const tok of [otherTok, student.token, (await fx.login(fx.admin)).token]) {
    const r = await fx.request('/exams', { method: 'POST', token: tok, body });
    assert.equal(r.status, 403);
  }

  const [a, b] = await Promise.all([
    fx.request('/exams', { method: 'POST', token, body: { ...body, date: '2027-01-06' } }),
    fx.request('/exams', { method: 'POST', token, body: { ...body, date: '2027-01-07' } })
  ]);
  assert.equal(a.status, 201);
  assert.equal(b.status, 201);
  const rounds = [(await a.json()).round, (await b.json()).round].sort();
  assert.deepEqual(rounds, [2, 3]);

  const list = await (await fx.request('/exams', { token })).json();
  assert.ok('today' in list);
  assert.equal(list.classes.length, 1);
  assert.ok(list.items.every(item => !('score' in item) && !('paid' in item)));
  const own = await (await fx.request('/exams', { token: student.token })).json();
  assert.equal(own.items.length, 3);
  for (const item of own.items) {
    assert.equal(item.score, null);
    assert.equal(item.passed, null);
    assert.equal(item.paid, false);
    assert.ok('round' in item && 'classId' in item && 'studentCount' in item && 'status' in item);
  }

  const otherList = await (await fx.request('/exams', { token: otherTok })).json();
  assert.equal(otherList.items.length, 0);

  await fx.prisma.enrollment.updateMany({ where: { classId }, data: { withdrawnAt: new Date() } });
  assert.equal((await (await fx.request('/exams', { token: student.token })).json()).items.length, 0);
  const after = await (await fx.request('/exams', { token })).json();
  const mine = after.items.filter((i) => i.classId === classId);
  for (const item of mine) assert.equal(item.studentCount, 0);
});

test('Lịch thi cập nhật điểm công bố, ngày Việt Nam và công nợ toàn kỳ kể cả lớp không có lịch', async t => {
  const fx = await (await Ctx.start(t)).fixture(t);
  const { vietnamToday } = require('../src/services/timetable');
  const today = vietnamToday();
  const date = offset => new Date(Date.parse(today) + offset * 86400000).toISOString().slice(0, 10);
  const term = { semester: 'HK1', academicYear: '2025-2026' };
  const c = await fx.createClass({ ...term, startsOn: date(-100), endsOn: date(-5) });
  const teacher = await fx.login(fx.teacher);
  const { token } = await fx.login(fx.student);
  const studentId = fx.student.id;
  const classId = c.id;
  const { id: enrollmentId } = await fx.prisma.enrollment.create({ data: { studentId, classId } });
  for (const offset of [-1, 0, 1]) {
    const body = { classId, date: date(offset), time: '09:00', room: '103-A3', method: 'Thực hành' };
    assert.equal((await fx.request('/exams', { method: 'POST', token: teacher.token, body })).status, 201);
  }
  const get = async () => (await fx.request('/exams', { token })).json();
  const before = await get();
  assert.deepEqual(before.items.map(x => x.status), ['Đã qua', 'Hôm nay', 'Đang chờ']);
  assert.ok(before.items.every(item => item.score === null && item.passed === null));
  const { id: publicationId } = await fx.prisma.publication.create({ data: { classId, publisherId: fx.teacher.id, version: 1 } });
  await fx.prisma.publicationResult.create({ data: { publicationId, classId, enrollmentId, finalScore: 0, passed: false, details: [] } });
  await fx.prisma.courseClass.update({ where: { id: classId }, data: { gradeVersion: 2, publishedVersion: 1, publishedAt: new Date() } });
  const payment = await (await fx.request('/finance', { method: 'POST', token, body: term })).json();
  assert.equal((await fx.request('/finance/' + payment.id + '/pay', { method: 'POST', token })).status, 200);
  const after = await get();
  assert.ok(after.items.every(x => x.paid));
  assert.deepEqual(after.items.map(x => [x.status, x.score, x.passed]), [
    ['Đã qua', 0, false],
    ['Hôm nay', null, null],
    ['Đang chờ', null, null],
  ]);
  const extra = await fx.createClass(term);
  await fx.prisma.enrollment.create({ data: { studentId, classId: extra.id } });
  assert.ok((await get()).items.every(x => !x.paid));
});
