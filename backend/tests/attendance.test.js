const test = require('node:test');
const assert = require('node:assert/strict');
const { Ctx } = require('./helpers');

async function enrollStudent(fixture, classId, token) {
  const res = await fixture.request(`/classes/${classId}/enrollment`, {
    method: 'POST',
    token,
  });
  assert.equal(res.status, 201);
  return (await res.json()).enrollmentId;
}

async function createSession(fixture, classId, token, date) {
  const res = await fixture.request(`/classes/${classId}/sessions`, {
    method: 'POST',
    token,
    body: { date },
  });
  assert.equal(res.status, 201);
  return res.json();
}

test('Tạo buổi học, sắp xếp ngày tăng dần, chặn ngày trùng và ngày không hợp lệ', async (t) => {
  const ctx = await Ctx.start(t);
  const fixture = await ctx.fixture(t);
  const teacherAuth = await fixture.login(fixture.teacher);

  const course = await fixture.createClass({
    startsOn: '2026-09-01',
    endsOn: '2026-09-30',
    isOpen: true,
  });

  const emptyListRes = await fixture.request(`/classes/${course.id}/sessions`, {
    token: teacherAuth.token,
  });
  assert.equal(emptyListRes.status, 200);
  assert.deepEqual(await emptyListRes.json(), { items: [] });

  const laterSession = await createSession(fixture, course.id, teacherAuth.token, '2026-09-12');
  assert.equal(typeof laterSession.id, 'string');
  assert.equal(laterSession.date, '2026-09-12');
  assert.equal(laterSession.version, 0);

  const earlierSession = await createSession(fixture, course.id, teacherAuth.token, '2026-09-03');
  assert.equal(earlierSession.date, '2026-09-03');
  assert.equal(earlierSession.version, 0);

  const listRes = await fixture.request(`/classes/${course.id}/sessions`, {
    token: teacherAuth.token,
  });
  assert.equal(listRes.status, 200);
  const listBody = await listRes.json();
  assert.deepEqual(listBody.items, [
    { id: earlierSession.id, date: '2026-09-03', version: 0 },
    { id: laterSession.id, date: '2026-09-12', version: 0 },
  ]);

  const duplicateRes = await fixture.request(`/classes/${course.id}/sessions`, {
    method: 'POST',
    token: teacherAuth.token,
    body: { date: '2026-09-12' },
  });
  assert.equal(duplicateRes.status, 409);
  assert.equal((await duplicateRes.json()).code, 'SESSION_EXISTS');

  for (const invalidDate of ['2026-08-31', '2026-10-01', '2026-02-30']) {
    const invalidRes = await fixture.request(`/classes/${course.id}/sessions`, {
      method: 'POST',
      token: teacherAuth.token,
      body: { date: invalidDate },
    });
    assert.equal(invalidRes.status, 400);
    assert.equal((await invalidRes.json()).code, 'VALIDATION');
  }

  const extraFieldRes = await fixture.request(`/classes/${course.id}/sessions`, {
    method: 'POST',
    token: teacherAuth.token,
    body: { date: '2026-09-15', extra: true },
  });
  assert.equal(extraFieldRes.status, 400);
  assert.equal((await extraFieldRes.json()).code, 'VALIDATION');
});

test('Chặn sai lớp, sai người, trùng enrollmentId, sửa đúng một ô và rollback lô lỗi', async (t) => {
  const ctx = await Ctx.start(t);
  const fixture = await ctx.fixture(t);
  const studentTwo = await fixture.createUser('STUDENT');
  const studentOther = await fixture.createUser('STUDENT');
  const teacherAuth = await fixture.login(fixture.teacher);
  const studentOneAuth = await fixture.login(fixture.student);
  const studentTwoAuth = await fixture.login(studentTwo);
  const studentOtherAuth = await fixture.login(studentOther);

  const classA = await fixture.createClass({
    startsOn: '2026-09-01',
    endsOn: '2026-09-30',
    isOpen: true,
    slots: [{ weekday: 1, start: '08:00', end: '09:30' }],
  });
  const classB = await fixture.createClass({
    startsOn: '2026-09-01',
    endsOn: '2026-09-30',
    isOpen: true,
    slots: [{ weekday: 2, start: '10:00', end: '11:30' }],
  });

  const enrollOne = await enrollStudent(fixture, classA.id, studentOneAuth.token);
  const enrollTwo = await enrollStudent(fixture, classA.id, studentTwoAuth.token);
  const enrollOtherClass = await enrollStudent(fixture, classB.id, studentOtherAuth.token);

  const sessionA1 = await createSession(fixture, classA.id, teacherAuth.token, '2026-09-07');
  const sessionA2 = await createSession(fixture, classA.id, teacherAuth.token, '2026-09-14');
  const sessionB1 = await createSession(fixture, classB.id, teacherAuth.token, '2026-09-08');

  const wrongClassGet = await fixture.request(
    `/classes/${classA.id}/sessions/${sessionB1.id}/attendance`,
    { token: teacherAuth.token },
  );
  assert.equal(wrongClassGet.status, 404);
  assert.equal((await wrongClassGet.json()).code, 'NOT_FOUND');

  const wrongClassPut = await fixture.request(
    `/classes/${classA.id}/sessions/${sessionB1.id}/attendance`,
    {
      method: 'PUT',
      token: teacherAuth.token,
      body: {
        version: 0,
        entries: [{ enrollmentId: enrollOne, status: 'PRESENT' }],
      },
    },
  );
  assert.equal(wrongClassPut.status, 404);
  assert.equal((await wrongClassPut.json()).code, 'NOT_FOUND');

  const duplicateEntryRes = await fixture.request(
    `/classes/${classA.id}/sessions/${sessionA1.id}/attendance`,
    {
      method: 'PUT',
      token: teacherAuth.token,
      body: {
        version: 0,
        entries: [
          { enrollmentId: enrollOne, status: 'PRESENT' },
          { enrollmentId: enrollOne.toUpperCase(), status: 'ABSENT' },
        ],
      },
    },
  );
  assert.equal(duplicateEntryRes.status, 400);
  assert.equal((await duplicateEntryRes.json()).code, 'VALIDATION');

  const emptyEntriesRes = await fixture.request(
    `/classes/${classA.id}/sessions/${sessionA1.id}/attendance`,
    {
      method: 'PUT',
      token: teacherAuth.token,
      body: { version: 0, entries: [] },
    },
  );
  assert.equal(emptyEntriesRes.status, 400);
  assert.equal((await emptyEntriesRes.json()).code, 'VALIDATION');

  const initialReadRes = await fixture.request(
    `/classes/${classA.id}/sessions/${sessionA1.id}/attendance`,
    { token: teacherAuth.token },
  );
  assert.equal(initialReadRes.status, 200);
  const initialRead = await initialReadRes.json();
  assert.equal(initialRead.session.version, 0);
  assert.equal(initialRead.rows.length, 2);
  assert.equal(initialRead.rows.every((row) => row.status === null), true);
  for (const row of initialRead.rows) {
    assert.deepEqual(Object.keys(row.student).sort(), ['code', 'fullName', 'id']);
  }

  const saveA1Res = await fixture.request(
    `/classes/${classA.id}/sessions/${sessionA1.id}/attendance`,
    {
      method: 'PUT',
      token: teacherAuth.token,
      body: {
        version: 0,
        entries: [
          { enrollmentId: enrollOne, status: 'PRESENT' },
          { enrollmentId: enrollTwo, status: 'ABSENT' },
        ],
      },
    },
  );
  assert.equal(saveA1Res.status, 200);
  const saveA1 = await saveA1Res.json();
  assert.equal(saveA1.session.version, 1);
  const a1ByEnroll = new Map(saveA1.rows.map((row) => [row.enrollmentId, row.status]));
  assert.equal(a1ByEnroll.get(enrollOne), 'PRESENT');
  assert.equal(a1ByEnroll.get(enrollTwo), 'ABSENT');

  const saveA2Res = await fixture.request(
    `/classes/${classA.id}/sessions/${sessionA2.id}/attendance`,
    {
      method: 'PUT',
      token: teacherAuth.token,
      body: {
        version: 0,
        entries: [
          { enrollmentId: enrollOne, status: 'EXCUSED' },
          { enrollmentId: enrollTwo, status: 'PRESENT' },
        ],
      },
    },
  );
  assert.equal(saveA2Res.status, 200);

  const singleCellRes = await fixture.request(
    `/classes/${classA.id}/sessions/${sessionA1.id}/attendance`,
    {
      method: 'PUT',
      token: teacherAuth.token,
      body: {
        version: 1,
        entries: [{ enrollmentId: enrollOne, status: 'EXCUSED' }],
      },
    },
  );
  assert.equal(singleCellRes.status, 200);
  const singleCell = await singleCellRes.json();
  assert.equal(singleCell.session.version, 2);
  const afterSingle = new Map(singleCell.rows.map((row) => [row.enrollmentId, row.status]));
  assert.equal(afterSingle.get(enrollOne), 'EXCUSED');
  assert.equal(afterSingle.get(enrollTwo), 'ABSENT');

  const untouchedA2Res = await fixture.request(
    `/classes/${classA.id}/sessions/${sessionA2.id}/attendance`,
    { token: teacherAuth.token },
  );
  assert.equal(untouchedA2Res.status, 200);
  const untouchedA2 = await untouchedA2Res.json();
  assert.equal(untouchedA2.session.version, 1);
  const a2ByEnroll = new Map(untouchedA2.rows.map((row) => [row.enrollmentId, row.status]));
  assert.equal(a2ByEnroll.get(enrollOne), 'EXCUSED');
  assert.equal(a2ByEnroll.get(enrollTwo), 'PRESENT');

  const wrongStudentRollbackRes = await fixture.request(
    `/classes/${classA.id}/sessions/${sessionA1.id}/attendance`,
    {
      method: 'PUT',
      token: teacherAuth.token,
      body: {
        version: 2,
        entries: [
          { enrollmentId: enrollOne, status: 'ABSENT' },
          { enrollmentId: enrollOtherClass, status: 'PRESENT' },
        ],
      },
    },
  );
  assert.equal(wrongStudentRollbackRes.status, 409);
  assert.equal((await wrongStudentRollbackRes.json()).code, 'INVALID_ENROLLMENT');

  const unknownStudentRes = await fixture.request(
    `/classes/${classA.id}/sessions/${sessionA1.id}/attendance`,
    {
      method: 'PUT',
      token: teacherAuth.token,
      body: {
        version: 2,
        entries: [
          { enrollmentId: enrollOne, status: 'PRESENT' },
          { enrollmentId: '00000000-0000-4000-8000-000000000099', status: 'PRESENT' },
        ],
      },
    },
  );
  assert.equal(unknownStudentRes.status, 409);
  assert.equal((await unknownStudentRes.json()).code, 'INVALID_ENROLLMENT');

  const afterRollbackRes = await fixture.request(
    `/classes/${classA.id}/sessions/${sessionA1.id}/attendance`,
    { token: teacherAuth.token },
  );
  assert.equal(afterRollbackRes.status, 200);
  const afterRollback = await afterRollbackRes.json();
  assert.equal(afterRollback.session.version, 2);
  const rolledBackMap = new Map(afterRollback.rows.map((row) => [row.enrollmentId, row.status]));
  assert.equal(rolledBackMap.get(enrollOne), 'EXCUSED');
  assert.equal(rolledBackMap.get(enrollTwo), 'ABSENT');
});

test('Hai lần lưu cùng version tuần tự và đồng thời chỉ một lần thành công', async (t) => {
  const ctx = await Ctx.start(t);
  const fixture = await ctx.fixture(t);
  const teacherAuth = await fixture.login(fixture.teacher);
  const studentAuth = await fixture.login(fixture.student);

  const course = await fixture.createClass({
    startsOn: '2026-09-01',
    endsOn: '2026-09-30',
    isOpen: true,
  });
  const enrollmentId = await enrollStudent(fixture, course.id, studentAuth.token);
  const session = await createSession(fixture, course.id, teacherAuth.token, '2026-09-10');

  const firstSave = await fixture.request(
    `/classes/${course.id}/sessions/${session.id}/attendance`,
    {
      method: 'PUT',
      token: teacherAuth.token,
      body: {
        version: 0,
        entries: [{ enrollmentId, status: 'PRESENT' }],
      },
    },
  );
  assert.equal(firstSave.status, 200);
  assert.equal((await firstSave.json()).session.version, 1);

  const staleSequential = await fixture.request(
    `/classes/${course.id}/sessions/${session.id}/attendance`,
    {
      method: 'PUT',
      token: teacherAuth.token,
      body: {
        version: 0,
        entries: [{ enrollmentId, status: 'ABSENT' }],
      },
    },
  );
  assert.equal(staleSequential.status, 409);
  assert.equal((await staleSequential.json()).code, 'STALE_VERSION');

  const concurrentAttempts = await Promise.all(
    ['ABSENT', 'EXCUSED'].map(async (status) => {
      const res = await fixture.request(
        `/classes/${course.id}/sessions/${session.id}/attendance`,
        {
          method: 'PUT',
          token: teacherAuth.token,
          body: {
            version: 1,
            entries: [{ enrollmentId, status }],
          },
        },
      );
      return { statusWanted: status, httpStatus: res.status, body: await res.json() };
    }),
  );

  const winners = concurrentAttempts.filter((item) => item.httpStatus === 200);
  const losers = concurrentAttempts.filter((item) => item.httpStatus === 409);
  assert.equal(winners.length, 1);
  assert.equal(losers.length, 1);
  assert.equal(winners[0].body.session.version, 2);
  assert.equal(losers[0].body.code, 'STALE_VERSION');

  const finalReadRes = await fixture.request(
    `/classes/${course.id}/sessions/${session.id}/attendance`,
    { token: teacherAuth.token },
  );
  assert.equal(finalReadRes.status, 200);
  const finalRead = await finalReadRes.json();
  assert.equal(finalRead.session.version, 2);
  assert.equal(finalRead.rows[0].status, winners[0].statusWanted);
});

test('Phân biệt vắng với có phép, null chưa ghi và rút rồi đăng ký lại giữ lịch sử chuyên cần', async (t) => {
  const ctx = await Ctx.start(t);
  const fixture = await ctx.fixture(t);
  const studentTwo = await fixture.createUser('STUDENT');
  const teacherAuth = await fixture.login(fixture.teacher);
  const studentOneAuth = await fixture.login(fixture.student);
  const studentTwoAuth = await fixture.login(studentTwo);

  const course = await fixture.createClass({
    startsOn: '2026-09-01',
    endsOn: '2026-09-30',
    isOpen: true,
  });
  const enrollOne = await enrollStudent(fixture, course.id, studentOneAuth.token);
  const enrollTwo = await enrollStudent(fixture, course.id, studentTwoAuth.token);

  const session1 = await createSession(fixture, course.id, teacherAuth.token, '2026-09-02');
  const session2 = await createSession(fixture, course.id, teacherAuth.token, '2026-09-04');
  const session3 = await createSession(fixture, course.id, teacherAuth.token, '2026-09-06');
  const session4 = await createSession(fixture, course.id, teacherAuth.token, '2026-09-08');

  const markSession = async (sessionId, version, entries) => {
    const res = await fixture.request(
      `/classes/${course.id}/sessions/${sessionId}/attendance`,
      {
        method: 'PUT',
        token: teacherAuth.token,
        body: { version, entries },
      },
    );
    assert.equal(res.status, 200);
    return res.json();
  };

  await markSession(session1.id, 0, [
    { enrollmentId: enrollOne, status: 'PRESENT' },
    { enrollmentId: enrollTwo, status: 'ABSENT' },
  ]);
  await markSession(session2.id, 0, [
    { enrollmentId: enrollOne, status: 'ABSENT' },
    { enrollmentId: enrollTwo, status: 'PRESENT' },
  ]);
  await markSession(session3.id, 0, [
    { enrollmentId: enrollOne, status: 'EXCUSED' },
    { enrollmentId: enrollTwo, status: 'ABSENT' },
  ]);
  await markSession(session4.id, 0, [
    { enrollmentId: enrollTwo, status: 'ABSENT' },
  ]);

  const myOneRes = await fixture.request(`/classes/${course.id}/my-attendance`, {
    token: studentOneAuth.token,
  });
  assert.equal(myOneRes.status, 200);
  const myOne = await myOneRes.json();
  assert.deepEqual(Object.keys(myOne).sort(), ['absent', 'excused', 'items', 'present', 'unmarked']);
  assert.equal(myOne.present, 1);
  assert.equal(myOne.absent, 1);
  assert.equal(myOne.excused, 1);
  assert.equal(myOne.unmarked, 1);
  assert.deepEqual(myOne.items, [
    { sessionId: session1.id, date: '2026-09-02', status: 'PRESENT' },
    { sessionId: session2.id, date: '2026-09-04', status: 'ABSENT' },
    { sessionId: session3.id, date: '2026-09-06', status: 'EXCUSED' },
    { sessionId: session4.id, date: '2026-09-08', status: null },
  ]);

  const myTwoRes = await fixture.request(`/classes/${course.id}/my-attendance`, {
    token: studentTwoAuth.token,
  });
  assert.equal(myTwoRes.status, 200);
  const myTwo = await myTwoRes.json();
  assert.equal(myTwo.present, 1);
  assert.equal(myTwo.absent, 3);
  assert.equal(myTwo.excused, 0);
  assert.equal(myTwo.unmarked, 0);

  const withdrawRes = await fixture.request(`/classes/${course.id}/enrollment`, {
    method: 'DELETE',
    token: studentOneAuth.token,
  });
  assert.equal(withdrawRes.status, 200);

  const withdrawnMyRes = await fixture.request(`/classes/${course.id}/my-attendance`, {
    token: studentOneAuth.token,
  });
  assert.equal(withdrawnMyRes.status, 403);
  assert.equal((await withdrawnMyRes.json()).code, 'FORBIDDEN');

  const activeOnlyRes = await fixture.request(
    `/classes/${course.id}/sessions/${session1.id}/attendance`,
    { token: teacherAuth.token },
  );
  assert.equal(activeOnlyRes.status, 200);
  const activeOnly = await activeOnlyRes.json();
  assert.deepEqual(activeOnly.rows.map((row) => row.enrollmentId), [enrollTwo]);

  const saveWithdrawnRes = await fixture.request(
    `/classes/${course.id}/sessions/${session1.id}/attendance`,
    {
      method: 'PUT',
      token: teacherAuth.token,
      body: {
        version: activeOnly.session.version,
        entries: [
          { enrollmentId: enrollTwo, status: 'PRESENT' },
          { enrollmentId: enrollOne, status: 'ABSENT' },
        ],
      },
    },
  );
  assert.equal(saveWithdrawnRes.status, 409);
  assert.equal((await saveWithdrawnRes.json()).code, 'INVALID_ENROLLMENT');

  const verifyRollbackRes = await fixture.request(
    `/classes/${course.id}/sessions/${session1.id}/attendance`,
    { token: teacherAuth.token },
  );
  assert.equal(verifyRollbackRes.status, 200);
  const verifyRollback = await verifyRollbackRes.json();
  assert.equal(verifyRollback.session.version, activeOnly.session.version);
  assert.equal(verifyRollback.rows[0].status, 'ABSENT');

  const session5 = await createSession(fixture, course.id, teacherAuth.token, '2026-09-10');
  await markSession(session5.id, 0, [{ enrollmentId: enrollTwo, status: 'PRESENT' }]);

  const restoredEnrollId = await enrollStudent(fixture, course.id, studentOneAuth.token);
  assert.equal(restoredEnrollId, enrollOne);

  const restoredMyRes = await fixture.request(`/classes/${course.id}/my-attendance`, {
    token: studentOneAuth.token,
  });
  assert.equal(restoredMyRes.status, 200);
  const restoredMy = await restoredMyRes.json();
  assert.equal(restoredMy.present, 1);
  assert.equal(restoredMy.absent, 1);
  assert.equal(restoredMy.excused, 1);
  assert.equal(restoredMy.unmarked, 2);
  assert.deepEqual(restoredMy.items, [
    { sessionId: session1.id, date: '2026-09-02', status: 'PRESENT' },
    { sessionId: session2.id, date: '2026-09-04', status: 'ABSENT' },
    { sessionId: session3.id, date: '2026-09-06', status: 'EXCUSED' },
    { sessionId: session4.id, date: '2026-09-08', status: null },
    { sessionId: session5.id, date: '2026-09-10', status: null },
  ]);

  const restoredTeacherRes = await fixture.request(
    `/classes/${course.id}/sessions/${session1.id}/attendance`,
    { token: teacherAuth.token },
  );
  assert.equal(restoredTeacherRes.status, 200);
  const restoredTeacher = await restoredTeacherRes.json();
  const restoredMap = new Map(restoredTeacher.rows.map((row) => [row.enrollmentId, row.status]));
  assert.equal(restoredMap.get(enrollOne), 'PRESENT');
  assert.equal(restoredMap.get(enrollTwo), 'ABSENT');
});

test('Kiểm tra xác thực, phân quyền theo vai trò, phạm vi lớp và quyền riêng tư', async (t) => {
  const ctx = await Ctx.start(t);
  const fixture = await ctx.fixture(t);
  const otherTeacher = await fixture.createUser('TEACHER');
  const outsiderStudent = await fixture.createUser('STUDENT');

  const teacherAuth = await fixture.login(fixture.teacher);
  const otherTeacherAuth = await fixture.login(otherTeacher);
  const studentAuth = await fixture.login(fixture.student);
  const outsiderAuth = await fixture.login(outsiderStudent);
  const adminAuth = await fixture.login(fixture.admin);

  const course = await fixture.createClass({
    startsOn: '2026-09-01',
    endsOn: '2026-09-30',
    isOpen: true,
  });
  const enrollmentId = await enrollStudent(fixture, course.id, studentAuth.token);
  const session = await createSession(fixture, course.id, teacherAuth.token, '2026-09-05');

  const unauthenticatedChecks = [
    { path: `/classes/${course.id}/sessions`, method: 'GET' },
    { path: `/classes/${course.id}/sessions`, method: 'POST', body: { date: '2026-09-06' } },
    { path: `/classes/${course.id}/sessions/${session.id}/attendance`, method: 'GET' },
    {
      path: `/classes/${course.id}/sessions/${session.id}/attendance`,
      method: 'PUT',
      body: { version: 0, entries: [{ enrollmentId, status: 'PRESENT' }] },
    },
    { path: `/classes/${course.id}/my-attendance`, method: 'GET' },
  ];

  for (const check of unauthenticatedChecks) {
    const res = await fixture.request(check.path, {
      method: check.method,
      body: check.body,
    });
    assert.equal(res.status, 401);
    assert.equal((await res.json()).code, 'UNAUTHENTICATED');
  }

  const forbiddenForTeacherEndpoints = [
    otherTeacherAuth.token,
    studentAuth.token,
    outsiderAuth.token,
    adminAuth.token,
  ];
  for (const token of forbiddenForTeacherEndpoints) {
    const listRes = await fixture.request(`/classes/${course.id}/sessions`, { token });
    assert.equal(listRes.status, 403);
    assert.equal((await listRes.json()).code, 'FORBIDDEN');

    const createRes = await fixture.request(`/classes/${course.id}/sessions`, {
      method: 'POST',
      token,
      body: { date: '2026-09-06' },
    });
    assert.equal(createRes.status, 403);
    assert.equal((await createRes.json()).code, 'FORBIDDEN');

    const readRes = await fixture.request(
      `/classes/${course.id}/sessions/${session.id}/attendance`,
      { token },
    );
    assert.equal(readRes.status, 403);
    assert.equal((await readRes.json()).code, 'FORBIDDEN');

    const saveRes = await fixture.request(
      `/classes/${course.id}/sessions/${session.id}/attendance`,
      {
        method: 'PUT',
        token,
        body: { version: 0, entries: [{ enrollmentId, status: 'PRESENT' }] },
      },
    );
    assert.equal(saveRes.status, 403);
    assert.equal((await saveRes.json()).code, 'FORBIDDEN');
  }

  for (const token of [teacherAuth.token, otherTeacherAuth.token, adminAuth.token, outsiderAuth.token]) {
    const myRes = await fixture.request(`/classes/${course.id}/my-attendance`, { token });
    assert.equal(myRes.status, 403);
    assert.equal((await myRes.json()).code, 'FORBIDDEN');
  }
});

test('QR kiểm quyền, cấp lại, đóng, hết hạn và không ghi đè điểm danh', async t => {
  const ctx = await Ctx.start(t);
  const fx = await ctx.fixture(t);
  const teacher = (await fx.login(fx.teacher)).token;
  const student = (await fx.login(fx.student)).token;
  const other = (await fx.login(await fx.createUser('TEACHER'))).token;
  const { id } = await fx.createClass({ startsOn: '2026-01-01', endsOn: '2026-12-31', isOpen: true });
  const session = await createSession(fx, id, teacher, '2026-09-12');
  const path = `/classes/${id}/sessions/${session.id}/qr`;
  const issue = async () => {
    const response = await fx.request(path, { method: 'POST', token: teacher });
    assert.equal(response.status, 200);
    return (await response.json()).token;
  };
  const close = token => fx.request(path, { method: 'DELETE', token: teacher, body: { token } });
  const scan = (token, confirm = true) => fx.request('/attendance/qr', {
    method: 'POST', token: student, body: { token, confirm },
  });
  for (const token of [student, other]) {
    assert.equal((await fx.request(path, { method: 'POST', token })).status, 403);
  }
  const first = await issue();
  assert.equal((await scan(first)).status, 403);
  const enrollmentId = await enrollStudent(fx, id, student);
  const next = await issue();
  assert.equal((await scan(first)).status, 410);
  assert.equal((await close(first)).status, 200);
  assert.equal((await (await scan(next, false)).json()).present, false);
  const results = await Promise.all([scan(next), scan(next)]);
  for (const response of results) assert.equal((await response.json()).present, true);
  const where = { id: session.id };
  assert.equal((await fx.prisma.classSession.findUnique({ where })).version, 1);
  assert.equal((await close(next)).status, 200);
  assert.equal((await scan(next)).status, 410);
  const expired = await issue();
  await fx.prisma.classSession.update({ where, data: { qrExpiresAt: new Date(0) } });
  assert.equal((await scan(expired)).status, 410);
  const manual = await fx.request(`/classes/${id}/sessions/${session.id}/attendance`, {
    method: 'PUT', token: teacher, body: { version: 1, entries: [{ enrollmentId, status: 'EXCUSED' }] },
  });
  assert.equal(manual.status, 200);
  assert.equal((await scan(await issue())).status, 409);
});
