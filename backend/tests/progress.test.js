const test = require('node:test');
const assert = require('node:assert/strict');
const { Ctx } = require('./helpers');

test('Tiến trình, phiếu theo kỳ/lớp chỉ dùng kết quả công bố hiện hành của sinh viên', async t => {
  const ctx = await Ctx.start(t);
  const fx = await ctx.fixture(t);
  const { token } = await fx.login(fx.student);
  const past = { startsOn: '2020-09-01', endsOn: '2020-12-31', academicYear: '2020-2021' };
  const one = await fx.createClass({ ...past, credits: 4 });
  const two = await fx.createClass(past);
  const draft = await fx.createClass(past);
  const withdrawn = await fx.createClass(past);
  const future = await fx.createClass({ startsOn: '2099-01-01', endsOn: '2099-04-01' });
  for (const course of [one, two, draft, withdrawn, future]) {
    const classId = course.id;
    const { id: enrollmentId } = await fx.prisma.enrollment.create({
      data: { classId, studentId: fx.student.id, joinedAt: new Date('2020-09-01'), withdrawnAt: course === withdrawn ? new Date() : null },
    });
    if (course === draft) continue;
    for (const version of [1, 2]) {
      const { id: publicationId } = await fx.prisma.publication.create({ data: { classId, publisherId: fx.teacher.id, version } });
      const passed = course !== two || version === 1;
      await fx.prisma.publicationResult.create({
        data: { publicationId, classId, enrollmentId, finalScore: passed ? 7.5 : 0, passed, details: [{ name: 'Thi', weight: 100 }] },
      });
    }
    await fx.prisma.courseClass.update({ where: { id: classId }, data: { gradeVersion: 3, publishedVersion: 2, publishedAt: new Date() } });
  }
  const data = await (await fx.request('/progress', { token })).json();
  assert.equal(data.completedCredits, 4);
  assert.equal(data.courses.length, 3);
  assert.equal(data.courses.find(c => c.id === draft.id).finalScore, null);
  assert.equal(data.courses.find(c => c.id === two.id).finalScore, 0);
  const pdf = (params, by = token) => fx.request('/progress/recognition?' + params, { token: by });
  for (const params of ['classId=' + one.id, 'academicYear=2020-2021&semester=HK1']) {
    const res = await pdf(params);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), /application\/pdf/);
    assert.equal(Buffer.from(await res.arrayBuffer()).subarray(0, 5).toString(), '%PDF-');
  }
  assert.equal((await pdf('semester=HK1')).status, 400);
  assert.equal((await pdf('classId=' + draft.id)).status, 404);
  const outsider = await fx.login(await fx.createUser('STUDENT'));
  assert.equal((await pdf('classId=' + one.id, outsider.token)).status, 404);
});

test('Chỉ cố vấn phụ trách được xem tóm tắt, chỉ quản trị được đổi tổng tín chỉ', async t => {
  const ctx = await Ctx.start(t);
  const fx = await ctx.fixture(t);
  const admin = await fx.login(fx.admin);
  const teacher = await fx.login(fx.teacher);
  const other = await fx.login(await fx.createUser('TEACHER'));
  const major = await fx.createMajor();
  const change = (by, totalCredits) => fx.request('/organization/majors/' + major.id, {
    method: 'PUT', token: by.token, body: { totalCredits },
  });
  assert.equal((await change(teacher, 152)).status, 403);
  assert.equal((await change(admin, 0)).status, 400);
  assert.equal((await change(admin, 152)).status, 200);
  await fx.prisma.user.update({ where: { id: fx.teacher.id }, data: { facultyId: major.facultyId } });
  const room = await fx.prisma.homeroom.create({
    data: { advisorId: fx.teacher.id, majorId: major.id, cohort: 'K1', code: fx.namespace },
  });
  await fx.prisma.user.update({ where: { id: fx.student.id }, data: { majorId: major.id, homeroomId: room.id } });
  const summary = by => fx.request('/progress/advisees/' + fx.student.id, { token: by.token });
  assert.equal((await summary(other)).status, 404);
  const data = await (await summary(teacher)).json();
  assert.equal(data.totalCredits, 152);
  assert.equal(data.completedCredits, 0);
  assert.equal(data.code, fx.student.code);
  assert.ok(!('courses' in data || 'profile' in data));
});
