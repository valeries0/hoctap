const test = require('node:test');
const assert = require('node:assert/strict');
const { Ctx } = require('./helpers');
const { vietnamToday } = require('../src/services/timetable');

const DAY = 86400000;

function addDays(dateStr, days) {
  const time = Date.parse(`${dateStr}T00:00:00.000Z`);
  return new Date(time + days * DAY).toISOString().slice(0, 10);
}

function weekdayOf(dateStr) {
  return new Date(Date.parse(`${dateStr}T00:00:00.000Z`)).getUTCDay() || 7;
}

async function enrollStudent(fixture, classId, token) {
  const res = await fixture.request(`/classes/${classId}/enrollment`, {
    method: 'POST',
    token,
  });
  assert.equal(res.status, 201);
  return (await res.json()).enrollmentId;
}

async function readGradebook(fixture, classId, token) {
  const res = await fixture.request(`/classes/${classId}/grades`, { token });
  assert.equal(res.status, 200);
  return res.json();
}

async function setComponents(fixture, classId, token, components) {
  const current = await readGradebook(fixture, classId, token);
  const res = await fixture.request(`/classes/${classId}/components`, {
    method: 'PUT',
    token,
    body: { version: current.version, components },
  });
  assert.equal(res.status, 200);
  return res.json();
}

async function saveScores(fixture, classId, token, entries) {
  const current = await readGradebook(fixture, classId, token);
  const res = await fixture.request(`/classes/${classId}/scores`, {
    method: 'PUT',
    token,
    body: { version: current.version, entries },
  });
  assert.equal(res.status, 200);
  return res.json();
}

async function publishGrades(fixture, classId, token) {
  const current = await readGradebook(fixture, classId, token);
  const res = await fixture.request(`/classes/${classId}/publications`, {
    method: 'POST',
    token,
    body: { version: current.version },
  });
  assert.equal(res.status, 201);
  return res.json();
}

test('Lịch tuần kiểm tuần giáp tháng, giáp năm, biên ca, lọc kỳ, active và phân công lại', async (t) => {
  const ctx = await Ctx.start(t);
  const fixture = await ctx.fixture(t);
  const otherTeacher = await fixture.createUser('TEACHER');
  const teacherAuth = await fixture.login(fixture.teacher);
  const otherTeacherAuth = await fixture.login(otherTeacher);
  const studentAuth = await fixture.login(fixture.student);
  const adminAuth = await fixture.login(fixture.admin);

  const monthSpanA = await fixture.createClass({
    code: `${fixture.namespace}_MA`,
    name: 'Lớp giáp tháng A',
    academicYear: '2026-2027',
    semester: 'HK1',
    startsOn: '2026-08-31',
    endsOn: '2026-09-05',
    isOpen: true,
    slots: [
      { weekday: 1, start: '08:00', end: '09:30' },
      { weekday: 1, start: '09:30', end: '11:00' },
      { weekday: 6, start: '22:00', end: '24:00' },
    ],
  });
  const monthSpanB = await fixture.createClass({
    code: `${fixture.namespace}_MB`,
    name: 'Lớp giáp tháng B',
    academicYear: '2026-2027',
    semester: 'HK1',
    startsOn: '2026-09-01',
    endsOn: '2026-09-07',
    isOpen: true,
    slots: [
      { weekday: 1, start: '13:00', end: '15:00' },
      { weekday: 2, start: '00:00', end: '02:00' },
      { weekday: 7, start: '08:00', end: '10:00' },
    ],
  });
  const yearSpan = await fixture.createClass({
    code: `${fixture.namespace}_YR`,
    name: 'Lớp giáp năm',
    academicYear: '2027-2028',
    semester: 'HK2',
    startsOn: '2026-12-28',
    endsOn: '2027-01-03',
    isOpen: true,
    slots: [
      { weekday: 4, start: '18:00', end: '20:00' },
      { weekday: 5, start: '08:00', end: '10:00' },
      { weekday: 7, start: '22:00', end: '24:00' },
    ],
  });

  await enrollStudent(fixture, monthSpanA.id, studentAuth.token);
  await enrollStudent(fixture, monthSpanB.id, studentAuth.token);
  await enrollStudent(fixture, yearSpan.id, studentAuth.token);

  const monthWeekRes = await fixture.request('/timetable?weekStart=2026-08-31', {
    token: studentAuth.token,
  });
  assert.equal(monthWeekRes.status, 200);
  const monthWeek = await monthWeekRes.json();
  assert.equal(monthWeek.weekStart, '2026-08-31');
  assert.equal(monthWeek.terms.length, 2);
  assert.deepEqual(
    monthWeek.items.map((item) => [item.code, item.date, item.weekday, item.start, item.end]),
    [
      [monthSpanA.code, '2026-08-31', 1, '08:00', '09:30'],
      [monthSpanA.code, '2026-08-31', 1, '09:30', '11:00'],
      [monthSpanB.code, '2026-09-01', 2, '00:00', '02:00'],
      [monthSpanA.code, '2026-09-05', 6, '22:00', '24:00'],
      [monthSpanB.code, '2026-09-06', 7, '08:00', '10:00'],
    ],
  );

  const beforeStartRes = await fixture.request('/timetable?weekStart=2026-08-24', {
    token: studentAuth.token,
  });
  assert.equal(beforeStartRes.status, 200);
  assert.deepEqual((await beforeStartRes.json()).items, []);

  const yearWeekRes = await fixture.request('/timetable?weekStart=2026-12-28', {
    token: studentAuth.token,
  });
  assert.equal(yearWeekRes.status, 200);
  const yearWeek = await yearWeekRes.json();
  assert.deepEqual(
    yearWeek.items.map((item) => [item.code, item.date, item.weekday, item.start, item.end]),
    [
      [yearSpan.code, '2026-12-31', 4, '18:00', '20:00'],
      [yearSpan.code, '2027-01-01', 5, '08:00', '10:00'],
      [yearSpan.code, '2027-01-03', 7, '22:00', '24:00'],
    ],
  );

  const termFilteredRes = await fixture.request(
    '/timetable?weekStart=2026-12-28&academicYear=2026-2027&semester=hk1',
    { token: studentAuth.token },
  );
  assert.equal(termFilteredRes.status, 200);
  const termFiltered = await termFilteredRes.json();
  assert.equal(termFiltered.items.length, 0);
  assert.equal(termFiltered.terms.length, 2);

  const withdrawRes = await fixture.request(`/classes/${monthSpanA.id}/enrollment`, {
    method: 'DELETE',
    token: studentAuth.token,
  });
  assert.equal(withdrawRes.status, 200);

  const afterWithdrawRes = await fixture.request('/timetable?weekStart=2026-08-31', {
    token: studentAuth.token,
  });
  assert.equal(afterWithdrawRes.status, 200);
  const afterWithdraw = await afterWithdrawRes.json();
  assert.equal(afterWithdraw.items.some((item) => item.classId === monthSpanA.id), false);
  assert.equal(afterWithdraw.items.length, 2);

  const reassignRes = await fixture.request(`/admin/classes/${yearSpan.id}/teacher`, {
    method: 'PUT',
    token: adminAuth.token,
    body: { teacherId: otherTeacher.id },
  });
  assert.equal(reassignRes.status, 200);

  const oldTeacherTt = await fixture.request('/timetable?weekStart=2026-12-28', {
    token: teacherAuth.token,
  });
  assert.equal(oldTeacherTt.status, 200);
  assert.deepEqual((await oldTeacherTt.json()).items, []);

  const newTeacherTt = await fixture.request('/timetable?weekStart=2026-12-28', {
    token: otherTeacherAuth.token,
  });
  assert.equal(newTeacherTt.status, 200);
  assert.equal((await newTeacherTt.json()).items.length, 3);

  const defaultWeekRes = await fixture.request('/timetable', { token: teacherAuth.token });
  assert.equal(defaultWeekRes.status, 200);
  assert.equal(weekdayOf((await defaultWeekRes.json()).weekStart), 1);

  const adminDenied = await fixture.request('/timetable?weekStart=2026-08-31', {
    token: adminAuth.token,
  });
  assert.equal(adminDenied.status, 403);
  assert.equal((await adminDenied.json()).code, 'FORBIDDEN');

  for (const invalidQuery of [
    '?weekStart=2026-09-01',
    '?weekStart=2026-02-30',
    '?academicYear=2026-2028',
    '?extra=1',
  ]) {
    const badRes = await fixture.request(`/timetable${invalidQuery}`, {
      token: teacherAuth.token,
    });
    assert.equal(badRes.status, 400);
    assert.equal((await badRes.json()).code, 'VALIDATION');
  }

  const unauthRes = await fixture.request('/timetable');
  assert.equal(unauthRes.status, 401);
  assert.equal((await unauthRes.json()).code, 'UNAUTHENTICATED');
});

test('Dashboard sinh viên trả đúng lớp active, lịch hôm nay theo giờ Việt Nam, số vắng và thông báo', async (t) => {
  const ctx = await Ctx.start(t);
  const fixture = await ctx.fixture(t);
  const teacherAuth = await fixture.login(fixture.teacher);
  const studentAuth = await fixture.login(fixture.student);

  const todayDate = vietnamToday();
  const todayWeekday = weekdayOf(todayDate);
  const otherWeekday = todayWeekday === 7 ? 1 : todayWeekday + 1;

  const todayClass = await fixture.createClass({
    code: `${fixture.namespace}_TD1`,
    startsOn: todayDate,
    endsOn: addDays(todayDate, 14),
    isOpen: true,
    slots: [{ weekday: todayWeekday, start: '08:00', end: '09:30' }],
  });
  const otherDayClass = await fixture.createClass({
    code: `${fixture.namespace}_TD2`,
    startsOn: todayDate,
    endsOn: addDays(todayDate, 14),
    isOpen: true,
    slots: [{ weekday: otherWeekday, start: '14:00', end: '15:30' }],
  });

  const eToday = await enrollStudent(fixture, todayClass.id, studentAuth.token);
  await enrollStudent(fixture, otherDayClass.id, studentAuth.token);

  const s1 = await (await fixture.request(`/classes/${todayClass.id}/sessions`, {
    method: 'POST',
    token: teacherAuth.token,
    body: { date: todayDate },
  })).json();
  const s2 = await (await fixture.request(`/classes/${todayClass.id}/sessions`, {
    method: 'POST',
    token: teacherAuth.token,
    body: { date: addDays(todayDate, 1) },
  })).json();
  const s3 = await (await fixture.request(`/classes/${todayClass.id}/sessions`, {
    method: 'POST',
    token: teacherAuth.token,
    body: { date: addDays(todayDate, 2) },
  })).json();

  for (const [sessionId, status] of [[s1.id, 'ABSENT'], [s2.id, 'EXCUSED'], [s3.id, 'PRESENT']]) {
    const res = await fixture.request(`/classes/${todayClass.id}/sessions/${sessionId}/attendance`, {
      method: 'PUT',
      token: teacherAuth.token,
      body: { version: 0, entries: [{ enrollmentId: eToday, status }] },
    });
    assert.equal(res.status, 200);
  }

  const gb = await setComponents(fixture, todayClass.id, teacherAuth.token, [
    { name: 'Tổng hợp', weight: 100 },
  ]);
  await saveScores(fixture, todayClass.id, teacherAuth.token, [
    { enrollmentId: eToday, componentId: gb.components[0].id, value: 8 },
  ]);
  await publishGrades(fixture, todayClass.id, teacherAuth.token);

  const badFilter = await fixture.request('/dashboard?academicYear=2026-2027', {
    token: studentAuth.token,
  });
  assert.equal(badFilter.status, 400);
  assert.equal((await badFilter.json()).code, 'VALIDATION');

  const dashRes = await fixture.request('/dashboard', { token: studentAuth.token });
  assert.equal(dashRes.status, 200);
  const dash = await dashRes.json();
  assert.deepEqual(dash.classes.map((item) => item.id), [todayClass.id, otherDayClass.id]);
  assert.equal(dash.classes.every((item) => item.enrolled === true && !('publicationState' in item)), true);
  assert.deepEqual(dash.today, [{
    classId: todayClass.id,
    code: todayClass.code,
    name: todayClass.name,
    date: todayDate,
    start: '08:00',
    end: '09:30',
  }]);
  assert.deepEqual(dash.attendance, [
    { classId: todayClass.id, absent: 1 },
    { classId: otherDayClass.id, absent: 0 },
  ]);
  assert.equal(dash.unreadCount, 1);

  const notifBody = await (await fixture.request('/notifications', { token: studentAuth.token })).json();
  assert.equal(notifBody.items.length, 1);
  const readRes = await fixture.request(`/notifications/${notifBody.items[0].id}/read`, {
    method: 'PUT',
    token: studentAuth.token,
  });
  assert.equal(readRes.status, 200);

  const afterRead = await (await fixture.request('/dashboard', { token: studentAuth.token })).json();
  assert.equal(afterRead.unreadCount, 0);

  const withdrawRes = await fixture.request(`/classes/${todayClass.id}/enrollment`, {
    method: 'DELETE',
    token: studentAuth.token,
  });
  assert.equal(withdrawRes.status, 200);

  const afterWithdraw = await (await fixture.request('/dashboard', { token: studentAuth.token })).json();
  assert.deepEqual(afterWithdraw.classes.map((item) => item.id), [otherDayClass.id]);
  assert.deepEqual(afterWithdraw.today, []);
  assert.deepEqual(afterWithdraw.attendance, [{ classId: otherDayClass.id, absent: 0 }]);
});

test('Dashboard giảng viên tổng hợp theo lượt học active, lọc kỳ, không có tổng kết và cập nhật sau phân công lại', async (t) => {
  const ctx = await Ctx.start(t);
  const fixture = await ctx.fixture(t);
  const otherTeacher = await fixture.createUser('TEACHER');
  const s2 = await fixture.createUser('STUDENT');
  const s3 = await fixture.createUser('STUDENT');
  const s4 = await fixture.createUser('STUDENT');
  const sWithdrawn = await fixture.createUser('STUDENT');

  const teacherAuth = await fixture.login(fixture.teacher);
  const otherTeacherAuth = await fixture.login(otherTeacher);
  const adminAuth = await fixture.login(fixture.admin);
  const s1Auth = await fixture.login(fixture.student);
  const s2Auth = await fixture.login(s2);
  const s3Auth = await fixture.login(s3);
  const s4Auth = await fixture.login(s4);
  const sWAuth = await fixture.login(sWithdrawn);

  const classSmall = await fixture.createClass({
    code: `${fixture.namespace}_T1`,
    academicYear: '2026-2027',
    semester: 'HK1',
    startsOn: '2026-09-01',
    endsOn: '2026-09-30',
    isOpen: true,
    slots: [{ weekday: 1, start: '08:00', end: '09:30' }],
  });
  const classLarge = await fixture.createClass({
    code: `${fixture.namespace}_T2`,
    academicYear: '2026-2027',
    semester: 'HK1',
    startsOn: '2026-09-01',
    endsOn: '2026-09-30',
    isOpen: true,
    slots: [{ weekday: 2, start: '08:00', end: '09:30' }],
  });
  const classNextTerm = await fixture.createClass({
    code: `${fixture.namespace}_T3`,
    academicYear: '2027-2028',
    semester: 'HK2',
    startsOn: '2027-02-01',
    endsOn: '2027-02-28',
    isOpen: true,
    slots: [{ weekday: 3, start: '08:00', end: '09:30' }],
  });
  await fixture.createClass({
    code: `${fixture.namespace}_TO`,
    academicYear: '2026-2027',
    semester: 'HK1',
    teacherId: otherTeacher.id,
    isOpen: true,
  });

  const eSmall1 = await enrollStudent(fixture, classSmall.id, s1Auth.token);
  const eLarge1 = await enrollStudent(fixture, classLarge.id, s2Auth.token);
  const eLarge2 = await enrollStudent(fixture, classLarge.id, s3Auth.token);
  const eLarge3 = await enrollStudent(fixture, classLarge.id, s4Auth.token);
  const eLargeW = await enrollStudent(fixture, classLarge.id, sWAuth.token);
  await enrollStudent(fixture, classNextTerm.id, s1Auth.token);

  const gbSmall = await setComponents(fixture, classSmall.id, teacherAuth.token, [
    { name: 'Tổng', weight: 100 },
  ]);
  await saveScores(fixture, classSmall.id, teacherAuth.token, [
    { enrollmentId: eSmall1, componentId: gbSmall.components[0].id, value: 10 },
  ]);

  const gbLarge = await setComponents(fixture, classLarge.id, teacherAuth.token, [
    { name: 'Tổng', weight: 100 },
  ]);
  await saveScores(fixture, classLarge.id, teacherAuth.token, [
    { enrollmentId: eLarge1, componentId: gbLarge.components[0].id, value: 4 },
    { enrollmentId: eLarge2, componentId: gbLarge.components[0].id, value: 4 },
    { enrollmentId: eLarge3, componentId: gbLarge.components[0].id, value: 4 },
    { enrollmentId: eLargeW, componentId: gbLarge.components[0].id, value: 10 },
  ]);

  const withdrawRes = await fixture.request(`/classes/${classLarge.id}/enrollment`, {
    method: 'DELETE',
    token: sWAuth.token,
  });
  assert.equal(withdrawRes.status, 200);

  const hk1Res = await fixture.request('/dashboard?academicYear=2026-2027&semester=hk1', {
    token: teacherAuth.token,
  });
  assert.equal(hk1Res.status, 200);
  const hk1 = await hk1Res.json();
  assert.equal(hk1.terms.length, 2);
  assert.deepEqual(hk1.classes.map((item) => item.class.id), [classSmall.id, classLarge.id]);
  assert.deepEqual(hk1.stats, {
    enrolledCount: 4,
    missingCount: 0,
    completedCount: 4,
    passedCount: 1,
    failedCount: 3,
    average: 5.5,
    passRate: 25,
    histogram: [0, 0, 0, 0, 3, 0, 0, 0, 0, 0, 1],
    attendance: { present: 0, absent: 0, excused: 0 },
  });

  const hk2Res = await fixture.request('/dashboard?academicYear=2027-2028&semester=HK2', {
    token: teacherAuth.token,
  });
  assert.equal(hk2Res.status, 200);
  const hk2 = await hk2Res.json();
  assert.equal(hk2.terms.length, 2);
  assert.equal(hk2.classes.length, 1);
  assert.equal(hk2.stats.enrolledCount, 1);
  assert.equal(hk2.stats.missingCount, 1);
  assert.equal(hk2.stats.average, null);
  assert.equal(hk2.stats.passRate, null);

  const emptyTermRes = await fixture.request('/dashboard?academicYear=2030-2031', {
    token: teacherAuth.token,
  });
  assert.equal(emptyTermRes.status, 200);
  const emptyTerm = await emptyTermRes.json();
  assert.equal(emptyTerm.terms.length, 2);
  assert.deepEqual(emptyTerm.classes, []);
  assert.equal(emptyTerm.stats.enrolledCount, 0);
  assert.equal(emptyTerm.stats.average, null);
  assert.equal(emptyTerm.stats.passRate, null);

  const reassignRes = await fixture.request(`/admin/classes/${classSmall.id}/teacher`, {
    method: 'PUT',
    token: adminAuth.token,
    body: { teacherId: otherTeacher.id },
  });
  assert.equal(reassignRes.status, 200);

  const teacherAfter = await (await fixture.request(
    '/dashboard?academicYear=2026-2027&semester=HK1',
    { token: teacherAuth.token },
  )).json();
  assert.deepEqual(teacherAfter.classes.map((item) => item.class.id), [classLarge.id]);
  assert.equal(teacherAfter.stats.average, 4);
  assert.equal(teacherAfter.stats.passRate, 0);

  const otherAfter = await (await fixture.request(
    '/dashboard?academicYear=2026-2027&semester=HK1',
    { token: otherTeacherAuth.token },
  )).json();
  assert.equal(otherAfter.classes.some((item) => item.class.id === classSmall.id), true);
  assert.equal(otherAfter.stats.average, 10);
  assert.equal(otherAfter.stats.passRate, 100);
});

test('Dashboard quản trị tổng hợp hệ thống, lọc kỳ, đếm công bố và không lộ điểm cá nhân', async (t) => {
  const ctx = await Ctx.start(t);
  const fixture = await ctx.fixture(t);
  const teacherAuth = await fixture.login(fixture.teacher);
  const studentAuth = await fixture.login(fixture.student);
  const adminAuth = await fixture.login(fixture.admin);

  const semA = `${fixture.namespace}_A`;
  const semB = `${fixture.namespace}_B`;

  const unpublishedClass = await fixture.createClass({
    code: `${fixture.namespace}_A1`,
    academicYear: '2026-2027',
    semester: semA,
    isOpen: false,
  });
  const publishedClass = await fixture.createClass({
    code: `${fixture.namespace}_A2`,
    academicYear: '2026-2027',
    semester: semA,
    isOpen: true,
    slots: [{ weekday: 2, start: '08:00', end: '09:30' }],
  });
  const changedClass = await fixture.createClass({
    code: `${fixture.namespace}_A3`,
    academicYear: '2026-2027',
    semester: semA,
    isOpen: true,
    slots: [{ weekday: 3, start: '08:00', end: '09:30' }],
  });
  await fixture.createClass({
    code: `${fixture.namespace}_B1`,
    academicYear: '2027-2028',
    semester: semB,
    isOpen: true,
    slots: [{ weekday: 4, start: '08:00', end: '09:30' }],
  });

  const ePub = await enrollStudent(fixture, publishedClass.id, studentAuth.token);
  const eChg = await enrollStudent(fixture, changedClass.id, studentAuth.token);

  const gbPub = await setComponents(fixture, publishedClass.id, teacherAuth.token, [
    { name: 'Điểm', weight: 100 },
  ]);
  await saveScores(fixture, publishedClass.id, teacherAuth.token, [
    { enrollmentId: ePub, componentId: gbPub.components[0].id, value: 8 },
  ]);
  await publishGrades(fixture, publishedClass.id, teacherAuth.token);

  const gbChg = await setComponents(fixture, changedClass.id, teacherAuth.token, [
    { name: 'Điểm', weight: 100 },
  ]);
  await saveScores(fixture, changedClass.id, teacherAuth.token, [
    { enrollmentId: eChg, componentId: gbChg.components[0].id, value: 7 },
  ]);
  await publishGrades(fixture, changedClass.id, teacherAuth.token);
  await saveScores(fixture, changedClass.id, teacherAuth.token, [
    { enrollmentId: eChg, componentId: gbChg.components[0].id, value: 9 },
  ]);

  const filteredRes = await fixture.request(
    `/dashboard?academicYear=2026-2027&semester=${encodeURIComponent(semA)}`,
    { token: adminAuth.token },
  );
  assert.equal(filteredRes.status, 200);
  const filtered = await filteredRes.json();
  assert.equal(
    filtered.userCount,
    filtered.usersByRole.STUDENT + filtered.usersByRole.TEACHER + filtered.usersByRole.ADMIN,
  );
  assert.equal(filtered.usersByRole.STUDENT >= 1, true);
  assert.equal(filtered.usersByRole.TEACHER >= 1, true);
  assert.equal(filtered.usersByRole.ADMIN >= 1, true);
  assert.equal(filtered.classCount, 3);
  assert.equal(filtered.openCount, 2);
  assert.equal(filtered.publishedCount, 2);
  assert.deepEqual(filtered.publicationCounts, {
    UNPUBLISHED: 1,
    PUBLISHED: 1,
    CHANGED: 1,
  });
  assert.deepEqual(
    filtered.classes.map((item) => [item.id, item.publicationState]),
    [
      [unpublishedClass.id, 'UNPUBLISHED'],
      [publishedClass.id, 'PUBLISHED'],
      [changedClass.id, 'CHANGED'],
    ],
  );
  assert.equal(
    filtered.terms.some((term) => term.academicYear === '2027-2028' && term.semester === semB),
    true,
  );
  for (const item of filtered.classes) {
    assert.equal('rows' in item, false);
    assert.equal('scores' in item, false);
    assert.equal('students' in item, false);
  }

  const badYearRes = await fixture.request('/dashboard?academicYear=2026-2028', {
    token: adminAuth.token,
  });
  assert.equal(badYearRes.status, 400);
  assert.equal((await badYearRes.json()).code, 'VALIDATION');

  const unauthRes = await fixture.request('/dashboard');
  assert.equal(unauthRes.status, 401);
  assert.equal((await unauthRes.json()).code, 'UNAUTHENTICATED');
});
