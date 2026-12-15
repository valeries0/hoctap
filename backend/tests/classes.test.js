const test = require('node:test');
const assert = require('node:assert/strict');
const { Ctx } = require('./helpers');

const MISSING_ID = '00000000-0000-4000-8000-000000000000';

function classPayload(code, overrides = {}) {
  return {
    code,
    name: `Nhập môn lập trình ${code}`,
    semester: 'HK1',
    academicYear: '2026-2027',
    startsOn: '2026-09-01',
    endsOn: '2026-12-31',
    credits: 4,
    capacity: 30,
    slots: [{ weekday: 1, start: '08:00', end: '09:30' }],
    ...overrides,
  };
}

test('Tạo lớp mặc định đóng, DTO đúng vai trò, chuẩn hóa mã và chặn mã trùng', async (t) => {
  const ctx = await Ctx.start(t);
  const fixture = await ctx.fixture(t);
  const teacherAuth = await fixture.login(fixture.teacher);
  const studentAuth = await fixture.login(fixture.student);
  const adminAuth = await fixture.login(fixture.admin);

  const rawCode = `${fixture.namespace.toLowerCase()}_c1`;
  const createdRes = await fixture.request('/classes', {
    method: 'POST',
    token: teacherAuth.token,
    body: classPayload(rawCode, {
      slots: [
        { weekday: 3, start: '22:00', end: '24:00' },
        { weekday: 1, start: '09:30', end: '11:00' },
        { weekday: 1, start: '08:00', end: '09:30' },
      ],
    }),
  });
  assert.equal(createdRes.status, 201);
  const created = await createdRes.json();
  assert.equal(created.code, rawCode.toUpperCase());
  assert.equal(created.credits, 4);
  assert.equal(created.isOpen, false);
  assert.equal(created.enrolledCount, 0);
  assert.equal(created.publicationState, 'UNPUBLISHED');
  assert.equal('enrolled' in created, false);
  assert.equal('conflict' in created, false);
  assert.deepEqual(created.teacher, {
    id: fixture.teacher.id,
    code: fixture.teacher.code,
    fullName: fixture.teacher.fullName,
  });
  assert.deepEqual(created.slots, [
    { weekday: 1, start: '08:00', end: '09:30' },
    { weekday: 1, start: '09:30', end: '11:00' },
    { weekday: 3, start: '22:00', end: '24:00' },
  ]);

  const dupRes = await fixture.request('/classes', {
    method: 'POST',
    token: teacherAuth.token,
    body: classPayload(rawCode.toUpperCase()),
  });
  assert.equal(dupRes.status, 409);
  assert.equal((await dupRes.json()).code, 'CLASS_CODE_TAKEN');

  const studentCreate = await fixture.request('/classes', {
    method: 'POST',
    token: studentAuth.token,
    body: classPayload(`${fixture.namespace}_S1`),
  });
  assert.equal(studentCreate.status, 403);
  assert.equal((await studentCreate.json()).code, 'FORBIDDEN');

  const adminCreate = await fixture.request('/classes', {
    method: 'POST',
    token: adminAuth.token,
    body: classPayload(`${fixture.namespace}_A1`),
  });
  assert.equal(adminCreate.status, 403);
  assert.equal((await adminCreate.json()).code, 'FORBIDDEN');
});

test('Từ chối slot sai, ngày sai, năm học sai, sĩ số sai và UUID sai', async (t) => {
  const ctx = await Ctx.start(t);
  const fixture = await ctx.fixture(t);
  const teacherAuth = await fixture.login(fixture.teacher);

  const invalidPayloads = [
    ...[undefined, null, '', 0, -1, 1.5, 10001].map(credits =>
      classPayload(fixture.namespace + '_V0', { credits })
    ),
    classPayload(`${fixture.namespace}_V1`, {
      slots: [{ weekday: 1, start: '10:00', end: '10:00' }],
    }),
    classPayload(`${fixture.namespace}_V2`, {
      slots: [{ weekday: 1, start: '24:00', end: '24:00' }],
    }),
    classPayload(`${fixture.namespace}_V3`, {
      startsOn: '2026-10-10',
      endsOn: '2026-10-01',
    }),
    classPayload(`${fixture.namespace}_V4`, {
      slots: [
        { weekday: 2, start: '08:00', end: '09:30' },
        { weekday: 2, start: '09:00', end: '10:30' },
      ],
    }),
    classPayload(`${fixture.namespace}_V5`, {
      startsOn: '2026-09-07',
      endsOn: '2026-09-09',
      slots: [{ weekday: 5, start: '08:00', end: '09:30' }],
    }),
    classPayload(`${fixture.namespace}_V6`, {
      academicYear: '2026-2028',
    }),
    classPayload(`${fixture.namespace}_V7`, {
      capacity: 0,
    }),
    {
      ...classPayload(`${fixture.namespace}_V8`),
      isOpen: true,
    },
  ];

  for (const body of invalidPayloads) {
    const res = await fixture.request('/classes', {
      method: 'POST',
      token: teacherAuth.token,
      body,
    });
    assert.equal(res.status, 400);
    assert.equal((await res.json()).code, 'VALIDATION');
  }

  const badUuid = await fixture.request('/classes/not-a-uuid', {
    token: teacherAuth.token,
  });
  assert.equal(badUuid.status, 400);
  assert.equal((await badUuid.json()).code, 'VALIDATION');

  const notFound = await fixture.request(`/classes/${MISSING_ID}`, {
    token: teacherAuth.token,
  });
  assert.equal(notFound.status, 404);
  assert.equal((await notFound.json()).code, 'NOT_FOUND');
});

test('Mở/đóng lớp idempotent và kiểm soát quyền theo giảng viên phụ trách', async (t) => {
  const ctx = await Ctx.start(t);
  const fixture = await ctx.fixture(t);
  const otherTeacher = await fixture.createUser('TEACHER');
  const teacherAuth = await fixture.login(fixture.teacher);
  const otherTeacherAuth = await fixture.login(otherTeacher);
  const studentAuth = await fixture.login(fixture.student);
  const adminAuth = await fixture.login(fixture.admin);

  const course = await fixture.createClass({ isOpen: false });

  const openRes = await fixture.request(`/classes/${course.id}/registration`, {
    method: 'PUT',
    token: teacherAuth.token,
    body: { isOpen: true },
  });
  assert.equal(openRes.status, 200);
  assert.equal((await openRes.json()).isOpen, true);

  const openAgain = await fixture.request(`/classes/${course.id}/registration`, {
    method: 'PUT',
    token: teacherAuth.token,
    body: { isOpen: true },
  });
  assert.equal(openAgain.status, 200);
  assert.equal((await openAgain.json()).isOpen, true);

  const readOwn = await fixture.request(`/classes/${course.id}`, {
    token: teacherAuth.token,
  });
  assert.equal(readOwn.status, 200);
  assert.equal((await readOwn.json()).isOpen, true);

  const closeRes = await fixture.request(`/classes/${course.id}/registration`, {
    method: 'PUT',
    token: teacherAuth.token,
    body: { isOpen: false },
  });
  assert.equal(closeRes.status, 200);
  assert.equal((await closeRes.json()).isOpen, false);

  for (const token of [otherTeacherAuth.token, studentAuth.token, adminAuth.token]) {
    const denied = await fixture.request(`/classes/${course.id}/registration`, {
      method: 'PUT',
      token,
      body: { isOpen: true },
    });
    assert.equal(denied.status, 403);
    assert.equal((await denied.json()).code, 'FORBIDDEN');
  }

  const otherRead = await fixture.request(`/classes/${course.id}`, {
    token: otherTeacherAuth.token,
  });
  assert.equal(otherRead.status, 403);
  assert.equal((await otherRead.json()).code, 'FORBIDDEN');

  const otherRoster = await fixture.request(`/classes/${course.id}/students`, {
    token: otherTeacherAuth.token,
  });
  assert.equal(otherRoster.status, 403);
  assert.equal((await otherRoster.json()).code, 'FORBIDDEN');

  const studentRead = await fixture.request(`/classes/${course.id}`, {
    token: studentAuth.token,
  });
  assert.equal(studentRead.status, 403);
  assert.equal((await studentRead.json()).code, 'FORBIDDEN');

  const adminRead = await fixture.request(`/classes/${course.id}`, {
    token: adminAuth.token,
  });
  assert.equal(adminRead.status, 200);
  const adminDto = await adminRead.json();
  assert.equal(adminDto.publicationState, 'UNPUBLISHED');
  assert.equal('enrolled' in adminDto, false);

  const adminRoster = await fixture.request(`/classes/${course.id}/students`, {
    token: adminAuth.token,
  });
  assert.equal(adminRoster.status, 403);
  assert.equal((await adminRoster.json()).code, 'FORBIDDEN');
});

test('Lọc lớp theo mã, tên, học kỳ, năm học, trạng thái và phạm vi vai trò', async (t) => {
  const ctx = await Ctx.start(t);
  const fixture = await ctx.fixture(t);
  const otherTeacher = await fixture.createUser('TEACHER');
  const teacherAuth = await fixture.login(fixture.teacher);
  const studentAuth = await fixture.login(fixture.student);
  const adminAuth = await fixture.login(fixture.admin);

  const c1 = await fixture.createClass({
    code: `${fixture.namespace}_WEB1`,
    name: 'Phát triển Web cơ bản',
    semester: 'HK1',
    academicYear: '2026-2027',
    isOpen: true,
  });
  const c2 = await fixture.createClass({
    code: `${fixture.namespace}_DB2`,
    name: 'Cơ sở dữ liệu nâng cao',
    semester: 'HK2',
    academicYear: '2026-2027',
    isOpen: false,
  });
  const c3 = await fixture.createClass({
    code: `${fixture.namespace}_AI3`,
    name: 'Trí tuệ nhân tạo',
    semester: 'HK1',
    academicYear: '2027-2028',
    isOpen: true,
  });
  const cOther = await fixture.createClass({
    code: `${fixture.namespace}_OS4`,
    name: 'Hệ điều hành',
    semester: 'HK1',
    academicYear: '2026-2027',
    isOpen: true,
    teacherId: otherTeacher.id,
  });

  const teacherAll = await fixture.request('/classes', { token: teacherAuth.token });
  assert.equal(teacherAll.status, 200);
  const teacherBody = await teacherAll.json();
  assert.deepEqual(teacherBody.items.map((item) => item.id), [c3.id, c2.id, c1.id]);
  assert.equal(teacherBody.terms.length, 3);

  const byQuery = await fixture.request('/classes?q=cơ%20sở%20dữ%20liệu', {
    token: teacherAuth.token,
  });
  assert.equal(byQuery.status, 200);
  const byQueryBody = await byQuery.json();
  assert.deepEqual(byQueryBody.items.map((item) => item.id), [c2.id]);
  assert.equal(byQueryBody.terms.length, 3);

  const byTermAndOpen = await fixture.request(
    '/classes?academicYear=2026-2027&semester=hk1&isOpen=true',
    { token: teacherAuth.token },
  );
  assert.equal(byTermAndOpen.status, 200);
  assert.deepEqual((await byTermAndOpen.json()).items.map((item) => item.id), [c1.id]);

  const byClosed = await fixture.request('/classes?isOpen=false', {
    token: teacherAuth.token,
  });
  assert.equal(byClosed.status, 200);
  assert.deepEqual((await byClosed.json()).items.map((item) => item.id), [c2.id]);

  const badBool = await fixture.request('/classes?isOpen=1', {
    token: teacherAuth.token,
  });
  assert.equal(badBool.status, 400);
  assert.equal((await badBool.json()).code, 'VALIDATION');

  for (const token of [teacherAuth.token, adminAuth.token]) {
    const badMine = await fixture.request('/classes?mine=true', { token });
    assert.equal(badMine.status, 400);
    assert.equal((await badMine.json()).code, 'VALIDATION');
  }

  const adminList = await fixture.request(`/classes?q=${fixture.namespace}`, {
    token: adminAuth.token,
  });
  assert.equal(adminList.status, 200);
  const adminIds = (await adminList.json()).items.map((item) => item.id);
  assert.equal(adminIds.includes(c1.id), true);
  assert.equal(adminIds.includes(cOther.id), true);

  const studentList = await fixture.request(`/classes?q=${fixture.namespace}`, {
    token: studentAuth.token,
  });
  assert.equal(studentList.status, 200);
  const studentItems = (await studentList.json()).items;
  assert.equal(studentItems.length, 4);
  for (const item of studentItems) {
    assert.equal(item.enrolled, false);
    assert.equal(item.conflict, null);
    assert.equal('publicationState' in item, false);
  }

  const enrollRes = await fixture.request(`/classes/${c1.id}/enrollment`, {
    method: 'POST',
    token: studentAuth.token,
  });
  assert.equal(enrollRes.status, 201);

  const studentMine = await fixture.request('/classes?mine=true', {
    token: studentAuth.token,
  });
  assert.equal(studentMine.status, 200);
  const mineBody = await studentMine.json();
  assert.deepEqual(mineBody.items.map((item) => item.id), [c1.id]);
  assert.equal(mineBody.items[0].enrolled, true);
});
