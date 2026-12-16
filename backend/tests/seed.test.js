const test = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { Ctx } = require('./helpers');
const { seed, buildDemoDataset } = require('../prisma/seed');
const { validateSchedule, overlaps } = require('../src/services/schedule');
const { profileSchema } = require('../src/schemas/users');

test('Các nhóm demo đủ sĩ số, hồ sơ hợp lệ, không trùng lịch và có buổi để quét QR', () => {
  const demo = buildDemoDataset('DEMO', 'unused');
  assert.ok(demo.accounts.students.length >= 450);
  assert.ok(demo.accounts.teachers.length >= 130);
  assert.ok(demo.classes.length >= 300);
  const timetables = new Map();
  for (const person of demo.users) {
    assert.ok(person.profile.birthDate && person.profile.permanentAddress);
    profileSchema.parse(person.profile);
    if (person.role === 'STUDENT') {
      assert.ok(!('major' in person.profile) && !('faculty' in person.profile));
      const room = demo.homerooms.find(r => r.id === person.homeroomId);
      assert.ok(room);
      assert.equal(room.majorId, person.majorId);
      const major = demo.majors.find(m => m.id === person.majorId);
      const advisor = demo.users.find(u => u.id === room.advisorId);
      assert.equal(advisor.role, 'TEACHER');
      assert.equal(advisor.facultyId, major.facultyId);

    }
    if (person.role === 'TEACHER') {
      const assignments = demo.memberships.filter(link => link.teacherId === person.id);
      assert.ok(assignments.some(link => demo.departments.some(d => d.id === link.departmentId && d.facultyId === person.facultyId)));
      assert.ok(demo.faculties.some(f => f.id === person.facultyId));
    }
    timetables.set(person.id, []);
  }
  for (const room of demo.homerooms) {
    assert.equal(demo.users.filter(u => u.homeroomId === room.id).length, 24);
  }
  for (const department of demo.departments) {
    assert.ok(demo.memberships.some(link => link.departmentId === department.id));
    assert.ok(demo.classes.some(c => c.departmentId === department.id));
  }
  const shared = demo.classes.find(c => c.code === 'DEMO_CS102');
  const instructor = demo.users.find(u => u.id === shared.teacherId);
  assert.notEqual(instructor.facultyId, demo.departments.find(d => d.id === shared.departmentId).facultyId);
  for (const course of demo.classes) {
    assert.ok(demo.departments.some(d => d.id === course.departmentId));
    const slots = demo.slots.filter(s => s.classId === course.id);
    const schedule = validateSchedule({ ...course, slots });
    const active = demo.enrollments.filter(e => e.classId === course.id && !e.withdrawnAt);
    assert.ok([2, 3, 4].includes(course.credits));
    assert.ok(active.length <= course.capacity);
    for (const id of [course.teacherId, ...active.map(e => e.studentId)]) {
      const timetable = timetables.get(id);
      assert.ok(!timetable.some(other => overlaps(other, schedule)), course.code);
      timetable.push(schedule);
    }
  }
  const termByClass = new Map(demo.classes.map(c => [c.id, c.academicYear + c.semester]));
  const terms = new Map(demo.accounts.students.map(s => [s.id, new Set()]));
  for (const e of demo.enrollments) if (!e.withdrawnAt) terms.get(e.studentId).add(termByClass.get(e.classId));
  const counts = [...terms.values()].map(t => t.size);
  assert.ok(Math.min(...counts) >= 2 && Math.max(...counts) >= 6);
  const course = demo.classes.find(c => c.code === 'DEMO_CS301');
  const session = demo.sessions.find(s => s.classId === course.id && s.date.toISOString().startsWith('2026-12-15'));
  assert.ok(session);
  assert.ok(!demo.attendances.some(a => a.sessionId === session.id));
  const grades = demo.publicationResults.filter(r => r.classId === course.id).map(r => Number(r.finalScore));
  for (const [low, high] of [[0, 4], [4, 5], [5, 7], [7, 8], [8, 9], [9, 11]]) {
    assert.ok(grades.some(score => score >= low && score < high));
  }
});

test('Seed chạy lại không nhân bản, không ghi đè và khớp dashboard sinh viên', async t => {
  const ctx = await Ctx.start(t);
  const fx = await ctx.fixture(t);
  const { prisma } = fx;
  const namespace = 'QA' + randomBytes(7).toString('hex').toUpperCase();
  const password = randomBytes(16).toString('base64url');
  const outsider = () => prisma.user.findUniqueOrThrow({ where: { id: fx.student.id } });
  const before = await outsider();
  const first = await seed({ namespace, password, prisma });
  first.ids.faculties.forEach(fx.trackFaculty);
  first.ids.users.forEach(fx.trackUser);
  first.ids.classes.forEach(fx.trackClass);
  for (const [key, ids] of Object.entries(first.ids)) {
    assert.ok(ids.length > 0, key);
    assert.equal(first.created[key], ids.length, key);
  }
  assert.ok(first.created.exams > first.ids.classes.length);
  const exams = await prisma.exam.findMany({
    where: { classId: { in: first.ids.classes } },
    include: { courseClass: { select: { endsOn: true } } },
  });
  assert.equal(new Set(exams.map(e => e.classId)).size, first.ids.classes.length);
  assert.equal(new Set(exams.map(e => e.method)).size, 4);
  assert.ok(exams.every(e => e.date > e.courseClass.endsOn));
  assert.ok(first.created.payments > 500);
  const payments = await prisma.tuitionPayment.findMany({
    where: { studentId: { in: first.ids.users } },
    include: { enrollments: { select: { studentId: true, courseClass: { select: { credits: true } } } } },
  });
  assert.equal(payments.length, first.created.payments);
  for (const p of payments) {
    assert.ok(p.enrollments.every(e => e.studentId === p.studentId));
    assert.equal(Number(p.amount), p.rate * p.enrollments.reduce((n, e) => n + e.courseClass.credits, 0));
  }
  const admin = await fx.login({ email: first.accounts.admin.email, password });
  const list = await fx.request('/admin/users?q=' + namespace, { token: admin.token });
  assert.equal(list.status, 200);
  assert.equal((await list.json()).items.length, first.ids.users.length);
  const report = await fx.request('/admin/finance', { token: admin.token });
  assert.equal(report.status, 200);
  assert.ok((await report.json()).terms.some(term => term.paid > 0 && term.due > 0));
  const student = first.accounts.students[0];
  const updatedProfile = { specialization: 'Chuyên ngành đã sửa' };
  const studentBefore = await prisma.user.findUniqueOrThrow({ where: { id: student.id } });
  assert.ok(studentBefore.homeroomId && studentBefore.majorId);
  await prisma.courseClass.update({ where: { id: first.ids.classes[0] }, data: { departmentId: null } });
  await prisma.user.update({
    where: { id: student.id },
    data: { fullName: 'Sinh viên đã sửa', profile: updatedProfile, homeroomId: null },
  });
  const second = await seed({ namespace, password, prisma });
  assert.deepEqual(second.ids, first.ids);
  for (const count of Object.values(second.created)) assert.equal(count, 0);
  assert.deepEqual(await outsider(), before);
  const persisted = await prisma.user.findUniqueOrThrow({ where: { id: student.id } });
  assert.deepEqual(persisted.profile, updatedProfile);
  assert.equal(persisted.majorId, studentBefore.majorId);
  assert.equal(persisted.homeroomId, null);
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
  assert.equal(courses.find(c => c.id === first.ids.classes[0]).departmentId, null);
  assert.ok(courses.some(c => c.isOpen) && courses.some(c => !c.isOpen));
  assert.ok(new Set(courses.map(c => c.semester + c.academicYear)).size > 1);
  const results = await prisma.publicationResult.findMany({
    where: { id: { in: first.ids.publicationResults } },
  });
  assert.equal(results.length, first.ids.publicationResults.length);
  assert.ok(results.some(r => r.finalScore === null));
  assert.ok(results.some(r => r.passed) && results.some(r => r.passed === false));
});

test('Seed bổ sung cơ cấu cho bản demo cũ, giữ nguyên thông tin người dùng và lớp', async t => {
  const ctx = await Ctx.start(t);
  const fx = await ctx.fixture(t);
  const { prisma } = fx;
  const namespace = 'QA' + randomBytes(7).toString('hex').toUpperCase();
  const password = randomBytes(16).toString('base64url');
  const demo = buildDemoDataset(namespace, 'unused', false);
  demo.faculties.forEach(f => fx.trackFaculty(f.id));
  demo.users.forEach(u => fx.trackUser(u.id));
  demo.classes.forEach(c => fx.trackClass(c.id));
  const teacher = demo.users.find(u => u.code === namespace + '_GV1');
  const student = demo.users.find(u => u.code === namespace + '_SV1');
  const course = demo.classes.find(c => c.code === namespace + '_CS102');
  await prisma.user.createMany({ data: [
    { ...teacher, facultyId: null },
    { ...student, majorId: null, homeroomId: null, fullName: 'Sinh viên bản cũ' },
  ] });
  await prisma.courseClass.create({ data: { ...course, departmentId: null, name: 'Tên đã chỉnh sửa' } });
  await seed({ namespace, password, prisma, expanded: false });
  const oldTeacher = await prisma.user.findUniqueOrThrow({ where: { id: teacher.id }, include: { departments: true } });
  const oldStudent = await prisma.user.findUniqueOrThrow({ where: { id: student.id } });
  const oldCourse = await prisma.courseClass.findUniqueOrThrow({ where: { id: course.id } });
  assert.equal(oldTeacher.facultyId, teacher.facultyId);
  assert.deepEqual(oldTeacher.departments.map(d => d.code).sort(), [namespace + '_CSDL', namespace + '_WEB']);
  assert.equal(oldStudent.majorId, student.majorId);
  assert.equal(oldStudent.homeroomId, student.homeroomId);
  assert.equal(oldCourse.departmentId, course.departmentId);
  assert.equal(oldStudent.fullName, 'Sinh viên bản cũ');
  assert.equal(oldCourse.name, 'Tên đã chỉnh sửa');
});
