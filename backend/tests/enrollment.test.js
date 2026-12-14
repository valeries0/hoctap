const test = require('node:test');
const assert = require('node:assert/strict');
const { Ctx } = require('./helpers');

test('Kiểm tra lớp đóng, đăng ký trùng, lớp đầy, rút khi chưa đăng ký và quyền', async (t) => {
  const ctx = await Ctx.start(t);
  const fixture = await ctx.fixture(t);
  const studentTwo = await fixture.createUser('STUDENT');
  const teacherAuth = await fixture.login(fixture.teacher);
  const studentAuth = await fixture.login(fixture.student);
  const studentTwoAuth = await fixture.login(studentTwo);
  const adminAuth = await fixture.login(fixture.admin);

  const course = await fixture.createClass({ capacity: 1, isOpen: false });

  const closedEnroll = await fixture.request(`/classes/${course.id}/enrollment`, {
    method: 'POST',
    token: studentAuth.token,
  });
  assert.equal(closedEnroll.status, 409);
  assert.equal((await closedEnroll.json()).code, 'CLASS_CLOSED');

  const bodyRejected = await fixture.request(`/classes/${course.id}/enrollment`, {
    method: 'POST',
    token: studentAuth.token,
    body: { studentId: studentTwo.id },
  });
  assert.equal(bodyRejected.status, 400);
  assert.equal((await bodyRejected.json()).code, 'VALIDATION');

  for (const token of [teacherAuth.token, adminAuth.token]) {
    const forbidden = await fixture.request(`/classes/${course.id}/enrollment`, {
      method: 'POST',
      token,
    });
    assert.equal(forbidden.status, 403);
    assert.equal((await forbidden.json()).code, 'FORBIDDEN');
  }

  const openRes = await fixture.request(`/classes/${course.id}/registration`, {
    method: 'PUT',
    token: teacherAuth.token,
    body: { isOpen: true },
  });
  assert.equal(openRes.status, 200);

  const notEnrolledWithdraw = await fixture.request(`/classes/${course.id}/enrollment`, {
    method: 'DELETE',
    token: studentAuth.token,
  });
  assert.equal(notEnrolledWithdraw.status, 409);
  assert.equal((await notEnrolledWithdraw.json()).code, 'NOT_ENROLLED');

  const firstEnroll = await fixture.request(`/classes/${course.id}/enrollment`, {
    method: 'POST',
    token: studentAuth.token,
  });
  assert.equal(firstEnroll.status, 201);
  const firstBody = await firstEnroll.json();
  assert.equal(typeof firstBody.enrollmentId, 'string');
  assert.equal(firstBody.class.enrolled, true);
  assert.equal(firstBody.class.enrolledCount, 1);

  const duplicateEnroll = await fixture.request(`/classes/${course.id}/enrollment`, {
    method: 'POST',
    token: studentAuth.token,
  });
  assert.equal(duplicateEnroll.status, 409);
  assert.equal((await duplicateEnroll.json()).code, 'ALREADY_ENROLLED');

  const fullEnroll = await fixture.request(`/classes/${course.id}/enrollment`, {
    method: 'POST',
    token: studentTwoAuth.token,
  });
  assert.equal(fullEnroll.status, 409);
  const fullBody = await fullEnroll.json();
  assert.equal(fullBody.code, 'CLASS_FULL');
  assert.match(fullBody.message, /1\/1/);

  await fixture.request(`/classes/${course.id}/registration`, {
    method: 'PUT',
    token: teacherAuth.token,
    body: { isOpen: false },
  });

  const closedAlready = await fixture.request(`/classes/${course.id}/enrollment`, {
    method: 'POST',
    token: studentAuth.token,
  });
  assert.equal(closedAlready.status, 409);
  assert.equal((await closedAlready.json()).code, 'CLASS_CLOSED');

  const closedWithdraw = await fixture.request(`/classes/${course.id}/enrollment`, {
    method: 'DELETE',
    token: studentAuth.token,
  });
  assert.equal(closedWithdraw.status, 409);
  assert.equal((await closedWithdraw.json()).code, 'CLASS_CLOSED');
});

test('Lịch giáp giờ, khoảng ngày không giao và lịch trùng theo ngày thực tế', async (t) => {
  const ctx = await Ctx.start(t);
  const fixture = await ctx.fixture(t);
  const studentAuth = await fixture.login(fixture.student);

  const baseClass = await fixture.createClass({
    code: `${fixture.namespace}_SCH1`,
    semester: 'HK1',
    startsOn: '2026-09-01',
    endsOn: '2026-09-30',
    isOpen: true,
    slots: [{ weekday: 1, start: '08:00', end: '09:30' }],
  });
  const adjacentClass = await fixture.createClass({
    code: `${fixture.namespace}_SCH2`,
    semester: 'HK1',
    startsOn: '2026-09-01',
    endsOn: '2026-09-30',
    isOpen: true,
    slots: [{ weekday: 1, start: '09:30', end: '11:00' }],
  });
  const disjointDateClass = await fixture.createClass({
    code: `${fixture.namespace}_SCH3`,
    semester: 'HK1',
    startsOn: '2026-10-01',
    endsOn: '2026-10-31',
    isOpen: true,
    slots: [{ weekday: 1, start: '08:00', end: '09:30' }],
  });
  const conflictClass = await fixture.createClass({
    code: `${fixture.namespace}_SCH4`,
    semester: 'HK2',
    startsOn: '2026-09-15',
    endsOn: '2026-10-15',
    isOpen: true,
    slots: [{ weekday: 1, start: '09:00', end: '10:00' }],
  });
  const noSharedDayA = await fixture.createClass({
    code: `${fixture.namespace}_SCH5`,
    startsOn: '2026-09-01',
    endsOn: '2026-09-09',
    isOpen: true,
    slots: [{ weekday: 5, start: '14:00', end: '15:30' }],
  });
  const noSharedDayB = await fixture.createClass({
    code: `${fixture.namespace}_SCH6`,
    startsOn: '2026-09-07',
    endsOn: '2026-09-18',
    isOpen: true,
    slots: [{ weekday: 5, start: '14:00', end: '15:30' }],
  });

  const baseEnroll = await fixture.request(`/classes/${baseClass.id}/enrollment`, {
    method: 'POST',
    token: studentAuth.token,
  });
  assert.equal(baseEnroll.status, 201);

  const catalogRes = await fixture.request(`/classes?q=${fixture.namespace}_SCH`, {
    token: studentAuth.token,
  });
  assert.equal(catalogRes.status, 200);
  const byId = new Map((await catalogRes.json()).items.map((item) => [item.id, item]));
  assert.equal(byId.get(adjacentClass.id).conflict, null);
  assert.equal(byId.get(disjointDateClass.id).conflict, null);
  assert.deepEqual(byId.get(conflictClass.id).conflict, {
    classId: baseClass.id,
    code: baseClass.code,
    weekday: 1,
    start: '09:00',
    end: '09:30',
  });

  const adjacentEnroll = await fixture.request(`/classes/${adjacentClass.id}/enrollment`, {
    method: 'POST',
    token: studentAuth.token,
  });
  assert.equal(adjacentEnroll.status, 201);

  const disjointEnroll = await fixture.request(`/classes/${disjointDateClass.id}/enrollment`, {
    method: 'POST',
    token: studentAuth.token,
  });
  assert.equal(disjointEnroll.status, 201);

  const conflictEnroll = await fixture.request(`/classes/${conflictClass.id}/enrollment`, {
    method: 'POST',
    token: studentAuth.token,
  });
  assert.equal(conflictEnroll.status, 409);
  const conflictBody = await conflictEnroll.json();
  assert.equal(conflictBody.code, 'SCHEDULE_CONFLICT');
  assert.equal(conflictBody.message.includes(baseClass.code), true);
  assert.equal(conflictBody.message.includes('09:00'), true);
  assert.equal(conflictBody.message.includes('09:30'), true);

  const noDayAEnroll = await fixture.request(`/classes/${noSharedDayA.id}/enrollment`, {
    method: 'POST',
    token: studentAuth.token,
  });
  assert.equal(noDayAEnroll.status, 201);

  const noDayBEnroll = await fixture.request(`/classes/${noSharedDayB.id}/enrollment`, {
    method: 'POST',
    token: studentAuth.token,
  });
  assert.equal(noDayBEnroll.status, 201);
});

test('Rút lớp giữ bản ghi bảo lưu trong roster và đăng ký lại phục hồi đúng enrollmentId', async (t) => {
  const ctx = await Ctx.start(t);
  const fixture = await ctx.fixture(t);
  const studentTwo = await fixture.createUser('STUDENT');
  const teacherAuth = await fixture.login(fixture.teacher);
  const studentAuth = await fixture.login(fixture.student);
  const studentTwoAuth = await fixture.login(studentTwo);

  const course = await fixture.createClass({ capacity: 5, isOpen: true });

  const firstEnroll = await fixture.request(`/classes/${course.id}/enrollment`, {
    method: 'POST',
    token: studentAuth.token,
  });
  assert.equal(firstEnroll.status, 201);
  const originalId = (await firstEnroll.json()).enrollmentId;

  const secondEnroll = await fixture.request(`/classes/${course.id}/enrollment`, {
    method: 'POST',
    token: studentTwoAuth.token,
  });
  assert.equal(secondEnroll.status, 201);
  const secondId = (await secondEnroll.json()).enrollmentId;

  const detailBefore = await fixture.request(`/classes/${course.id}`, {
    token: studentAuth.token,
  });
  assert.equal(detailBefore.status, 200);
  assert.equal((await detailBefore.json()).enrolledCount, 2);

  const withdrawRes = await fixture.request(`/classes/${course.id}/enrollment`, {
    method: 'DELETE',
    token: studentAuth.token,
  });
  assert.equal(withdrawRes.status, 200);
  const withdrawBody = await withdrawRes.json();
  assert.equal(withdrawBody.enrollmentId, originalId);
  assert.equal(withdrawBody.class.enrolled, false);
  assert.equal(withdrawBody.class.enrolledCount, 1);

  const detailAfterWithdraw = await fixture.request(`/classes/${course.id}`, {
    token: studentAuth.token,
  });
  assert.equal(detailAfterWithdraw.status, 403);
  assert.equal((await detailAfterWithdraw.json()).code, 'FORBIDDEN');

  const mineAfterWithdraw = await fixture.request('/classes?mine=true', {
    token: studentAuth.token,
  });
  assert.equal(mineAfterWithdraw.status, 200);
  assert.equal((await mineAfterWithdraw.json()).items.length, 0);

  const rosterWithdrawnRes = await fixture.request(`/classes/${course.id}/students`, {
    token: teacherAuth.token,
  });
  assert.equal(rosterWithdrawnRes.status, 200);
  const rosterWithdrawn = await rosterWithdrawnRes.json();
  assert.equal(rosterWithdrawn.enrolledCount, 1);
  assert.equal(rosterWithdrawn.items.length, 2);
  assert.equal(rosterWithdrawn.items[0].enrollmentId, secondId);
  assert.equal(rosterWithdrawn.items[0].withdrawnAt, null);
  assert.equal(rosterWithdrawn.items[1].enrollmentId, originalId);
  assert.notEqual(rosterWithdrawn.items[1].withdrawnAt, null);

  const restoreRes = await fixture.request(`/classes/${course.id}/enrollment`, {
    method: 'POST',
    token: studentAuth.token,
  });
  assert.equal(restoreRes.status, 201);
  const restoreBody = await restoreRes.json();
  assert.equal(restoreBody.enrollmentId, originalId);
  assert.equal(restoreBody.class.enrolled, true);
  assert.equal(restoreBody.class.enrolledCount, 2);

  const detailRestored = await fixture.request(`/classes/${course.id}`, {
    token: studentAuth.token,
  });
  assert.equal(detailRestored.status, 200);

  const rosterRestoredRes = await fixture.request(`/classes/${course.id}/students`, {
    token: teacherAuth.token,
  });
  assert.equal(rosterRestoredRes.status, 200);
  const rosterRestored = await rosterRestoredRes.json();
  assert.equal(rosterRestored.enrolledCount, 2);
  assert.equal(rosterRestored.items.every((item) => item.withdrawnAt === null), true);
  assert.equal(rosterRestored.items.some((item) => item.enrollmentId === originalId), true);
});

test('Promise.all tranh chỗ cuối chỉ cho đúng một sinh viên thành công', async (t) => {
  const ctx = await Ctx.start(t);
  const fixture = await ctx.fixture(t);
  const teacherAuth = await fixture.login(fixture.teacher);
  const firstAuth = await fixture.login(fixture.student);

  const racers = await Promise.all([
    fixture.createUser('STUDENT'),
    fixture.createUser('STUDENT'),
    fixture.createUser('STUDENT'),
  ]);
  const racerAuths = await Promise.all(racers.map((student) => fixture.login(student)));

  const course = await fixture.createClass({ capacity: 2, isOpen: true });
  const seedEnroll = await fixture.request(`/classes/${course.id}/enrollment`, {
    method: 'POST',
    token: firstAuth.token,
  });
  assert.equal(seedEnroll.status, 201);

  const attempts = await Promise.all(
    racerAuths.map(async (auth, index) => {
      const res = await fixture.request(`/classes/${course.id}/enrollment`, {
        method: 'POST',
        token: auth.token,
      });
      return { studentId: racers[index].id, status: res.status, body: await res.json() };
    }),
  );

  const winners = attempts.filter((item) => item.status === 201);
  const losers = attempts.filter((item) => item.status === 409);
  assert.equal(winners.length, 1);
  assert.equal(losers.length, racers.length - 1);
  assert.equal(winners[0].body.class.enrolled, true);
  assert.equal(winners[0].body.class.enrolledCount, 2);
  for (const loser of losers) {
    assert.equal(loser.body.code, 'CLASS_FULL');
  }

  const rosterRes = await fixture.request(`/classes/${course.id}/students`, {
    token: teacherAuth.token,
  });
  assert.equal(rosterRes.status, 200);
  const roster = await rosterRes.json();
  assert.equal(roster.enrolledCount, 2);
  assert.equal(roster.items.length, 2);
  assert.deepEqual(
    new Set(roster.items.map((item) => item.student.id)),
    new Set([fixture.student.id, winners[0].studentId]),
  );

  const classRes = await fixture.request(`/classes/${course.id}`, {
    token: teacherAuth.token,
  });
  assert.equal(classRes.status, 200);
  assert.equal((await classRes.json()).enrolledCount, 2);
});

test('Promise.all đăng ký đồng thời hai lớp trùng giờ chỉ cho đúng một lớp thành công', async (t) => {
  const ctx = await Ctx.start(t);
  const fixture = await ctx.fixture(t);
  const teacherAuth = await fixture.login(fixture.teacher);
  const studentAuth = await fixture.login(fixture.student);

  const classA = await fixture.createClass({
    code: `${fixture.namespace}_RACEA`,
    startsOn: '2026-09-01',
    endsOn: '2026-12-31',
    capacity: 5,
    isOpen: true,
    slots: [{ weekday: 2, start: '13:00', end: '14:30' }],
  });
  const classB = await fixture.createClass({
    code: `${fixture.namespace}_RACEB`,
    startsOn: '2026-09-01',
    endsOn: '2026-12-31',
    capacity: 5,
    isOpen: true,
    slots: [{ weekday: 2, start: '14:00', end: '15:30' }],
  });

  const attempts = await Promise.all(
    [classA, classB].map(async (course) => {
      const res = await fixture.request(`/classes/${course.id}/enrollment`, {
        method: 'POST',
        token: studentAuth.token,
      });
      return { classId: course.id, status: res.status, body: await res.json() };
    }),
  );

  const winners = attempts.filter((item) => item.status === 201);
  const losers = attempts.filter((item) => item.status === 409);
  assert.equal(winners.length, 1);
  assert.equal(losers.length, 1);
  assert.equal(losers[0].body.code, 'SCHEDULE_CONFLICT');

  const winnerId = winners[0].classId;
  const loserId = losers[0].classId;

  const mineRes = await fixture.request('/classes?mine=true', {
    token: studentAuth.token,
  });
  assert.equal(mineRes.status, 200);
  const mine = await mineRes.json();
  assert.deepEqual(mine.items.map((item) => item.id), [winnerId]);

  const winnerRosterRes = await fixture.request(`/classes/${winnerId}/students`, {
    token: teacherAuth.token,
  });
  assert.equal(winnerRosterRes.status, 200);
  const winnerRoster = await winnerRosterRes.json();
  assert.equal(winnerRoster.enrolledCount, 1);
  assert.equal(winnerRoster.items.length, 1);
  assert.equal(winnerRoster.items[0].student.id, fixture.student.id);

  const loserRosterRes = await fixture.request(`/classes/${loserId}/students`, {
    token: teacherAuth.token,
  });
  assert.equal(loserRosterRes.status, 200);
  const loserRoster = await loserRosterRes.json();
  assert.equal(loserRoster.enrolledCount, 0);
  assert.equal(loserRoster.items.length, 0);
});
