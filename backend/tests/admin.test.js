const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { Ctx } = require('./helpers');

test('Từ chối API sai quyền giữa STUDENT, TEACHER, ADMIN và kiểm UUID', async (t) => {
  const ctx = await Ctx.start(t);
  const fx = await ctx.fixture(t);
  const course = await fx.createClass({ isOpen: true });
  const [adminAuth, teacherAuth, studentAuth] = await Promise.all([
    fx.login(fx.admin),
    fx.login(fx.teacher),
    fx.login(fx.student),
  ]);

  for (const token of [studentAuth.token, teacherAuth.token]) {
    const listRes = await fx.request('/admin/users', { token });
    assert.equal(listRes.status, 403);
    assert.equal((await listRes.json()).code, 'FORBIDDEN');

    const createRes = await fx.request('/admin/users', {
      method: 'POST',
      token,
      body: {
        code: `${fx.namespace}_NOPE`,
        email: `${fx.namespace}_nope@example.test`,
        fullName: 'Không Có Quyền',
        password: 'MatKhau@123',
        role: 'TEACHER',
      },
    });
    assert.equal(createRes.status, 403);
    assert.equal((await createRes.json()).code, 'FORBIDDEN');

    const patchRes = await fx.request(`/admin/users/${fx.student.id}`, {
      method: 'PATCH',
      token,
      body: { locked: true },
    });
    assert.equal(patchRes.status, 403);
    assert.equal((await patchRes.json()).code, 'FORBIDDEN');

    const assignRes = await fx.request(`/admin/classes/${course.id}/teacher`, {
      method: 'PUT',
      token,
      body: { teacherId: fx.teacher.id },
    });
    assert.equal(assignRes.status, 403);
    assert.equal((await assignRes.json()).code, 'FORBIDDEN');
  }

  const adminCreateClass = await fx.request('/classes', {
    method: 'POST',
    token: adminAuth.token,
    body: {
      code: `${fx.namespace}_ADM_C1`,
      name: 'Lớp kiểm quyền',
      semester: 'HK1',
      academicYear: '2026-2027',
      startsOn: '2026-09-01',
      endsOn: '2026-12-31',
      credits: 3,
      capacity: 20,
      slots: [{ weekday: 1, start: '08:00', end: '09:30' }],
    },
  });
  assert.equal(adminCreateClass.status, 403);
  assert.equal((await adminCreateClass.json()).code, 'FORBIDDEN');

  const adminToggleReg = await fx.request(`/classes/${course.id}/registration`, {
    method: 'PUT',
    token: adminAuth.token,
    body: { isOpen: false },
  });
  assert.equal(adminToggleReg.status, 403);
  assert.equal((await adminToggleReg.json()).code, 'FORBIDDEN');

  const adminRoster = await fx.request(`/classes/${course.id}/students`, {
    token: adminAuth.token,
  });
  assert.equal(adminRoster.status, 403);
  assert.equal((await adminRoster.json()).code, 'FORBIDDEN');

  const adminEnroll = await fx.request(`/classes/${course.id}/enrollment`, {
    method: 'POST',
    token: adminAuth.token,
  });
  assert.equal(adminEnroll.status, 403);
  assert.equal((await adminEnroll.json()).code, 'FORBIDDEN');

  const badUserUuid = await fx.request('/admin/users/khong-phai-uuid', {
    method: 'PATCH',
    token: adminAuth.token,
    body: { locked: true },
  });
  assert.equal(badUserUuid.status, 400);
  assert.equal((await badUserUuid.json()).code, 'VALIDATION');

  const badClassUuid = await fx.request('/admin/classes/khong-phai-uuid/teacher', {
    method: 'PUT',
    token: adminAuth.token,
    body: { teacherId: fx.teacher.id },
  });
  assert.equal(badClassUuid.status, 400);
  assert.equal((await badClassUuid.json()).code, 'VALIDATION');
});

test('Quản trị viên tìm kiếm, lọc và tạo tài khoản TEACHER hoặc ADMIN', async (t) => {
  const ctx = await Ctx.start(t);
  const fx = await ctx.fixture(t);
  const adminAuth = await fx.login(fx.admin);

  const { facultyId } = await fx.createMajor();
  const invalidRole = await fx.request('/admin/users', {
    method: 'POST',
    token: adminAuth.token,
    body: {
      code: `${fx.namespace}_STX`,
      email: `${fx.namespace}_stx@example.test`,
      fullName: 'Sinh Viên Sai API',
      password: 'MatKhau@123',
      role: 'STUDENT',
    },
  });
  assert.equal(invalidRole.status, 400);
  assert.equal((await invalidRole.json()).code, 'VALIDATION');

  const teacherPassword = 'GiangVien@123';
  const createTeacherRes = await fx.request('/admin/users', {
    method: 'POST',
    token: adminAuth.token,
    body: {
      code: `${fx.namespace}_gv2`,
      email: `${fx.namespace}_GV2@Example.Test`,
      fullName: '  Lê Minh Khoa  ',
      password: teacherPassword,
      role: 'TEACHER', facultyId,
    },
  });
  assert.equal(createTeacherRes.status, 201);
  const createdTeacher = await createTeacherRes.json();
  assert.equal(createdTeacher.code, `${fx.namespace}_GV2`);
  assert.equal(createdTeacher.email, `${fx.namespace}_gv2@example.test`.toLowerCase());
  assert.equal(createdTeacher.fullName, 'Lê Minh Khoa');
  assert.equal(createdTeacher.role, 'TEACHER');
  assert.equal(createdTeacher.locked, false);
  assert.equal('token' in createdTeacher, false);
  assert.equal('passwordHash' in createdTeacher, false);

  const sessionCount = await fx.prisma.session.count({ where: { userId: createdTeacher.id } });
  assert.equal(sessionCount, 0);

  const createAdminRes = await fx.request('/admin/users', {
    method: 'POST',
    token: adminAuth.token,
    body: {
      code: `${fx.namespace}_ADM2`,
      email: `${fx.namespace}_adm2@example.test`,
      fullName: 'Phạm Quản Trị',
      password: 'QuanTri@123',
      role: 'ADMIN',
    },
  });
  assert.equal(createAdminRes.status, 201);
  assert.equal((await createAdminRes.json()).role, 'ADMIN');

  const dupEmail = await fx.request('/admin/users', {
    method: 'POST',
    token: adminAuth.token,
    body: {
      code: `${fx.namespace}_GV3`,
      email: createdTeacher.email,
      fullName: 'Trùng Email',
      password: teacherPassword,
      role: 'TEACHER', facultyId,
    },
  });
  assert.equal(dupEmail.status, 409);
  assert.equal((await dupEmail.json()).code, 'EMAIL_TAKEN');

  const dupCode = await fx.request('/admin/users', {
    method: 'POST',
    token: adminAuth.token,
    body: {
      code: createdTeacher.code,
      email: `${fx.namespace}_gv3@example.test`,
      fullName: 'Trùng Mã',
      password: teacherPassword,
      role: 'TEACHER', facultyId,
    },
  });
  assert.equal(dupCode.status, 409);
  assert.equal((await dupCode.json()).code, 'CODE_TAKEN');

  const badQuery = await fx.request('/admin/users?locked=yes', { token: adminAuth.token });
  assert.equal(badQuery.status, 400);
  assert.equal((await badQuery.json()).code, 'VALIDATION');

  const listRes = await fx.request(`/admin/users?q=${fx.namespace}_&role=TEACHER&locked=false`, {
    token: adminAuth.token,
  });
  assert.equal(listRes.status, 200);
  const list = await listRes.json();
  const ids = list.items.map((item) => item.id);
  assert.ok(ids.includes(fx.teacher.id));
  assert.ok(ids.includes(createdTeacher.id));
  assert.ok(list.items.every((item) => item.role === 'TEACHER' && item.locked === false));
  assert.ok(list.items.every((item) => !('passwordHash' in item)));
  const codes = list.items.map((item) => item.code);
  assert.deepEqual(codes, [...codes].sort());

  const teacherLogin = await fx.request('/auth/login', {
    method: 'POST',
    body: { identifier: createdTeacher.code, password: teacherPassword },
  });
  assert.equal(teacherLogin.status, 200);
});

test('Khóa, mở khóa tài khoản, tự bảo vệ admin và PATCH không ghi đè trường vắng', async (t) => {
  const ctx = await Ctx.start(t);
  const fx = await ctx.fixture(t);
  const adminAuth = await fx.login(fx.admin);
  const studentAuth = await fx.login(fx.student);

  const emptyPatch = await fx.request(`/admin/users/${fx.student.id}`, {
    method: 'PATCH',
    token: adminAuth.token,
    body: {},
  });
  assert.equal(emptyPatch.status, 400);
  assert.equal((await emptyPatch.json()).code, 'VALIDATION');

  const missingUser = await fx.request(`/admin/users/${randomUUID()}`, {
    method: 'PATCH',
    token: adminAuth.token,
    body: { locked: true },
  });
  assert.equal(missingUser.status, 404);
  assert.equal((await missingUser.json()).code, 'NOT_FOUND');

  const selfLock = await fx.request(`/admin/users/${fx.admin.id}`, {
    method: 'PATCH',
    token: adminAuth.token,
    body: { locked: true },
  });
  assert.equal(selfLock.status, 409);
  assert.equal((await selfLock.json()).code, 'SELF_PROTECTED');

  const selfDemote = await fx.request(`/admin/users/${fx.admin.id}`, {
    method: 'PATCH',
    token: adminAuth.token,
    body: { role: 'TEACHER' },
  });
  assert.equal(selfDemote.status, 409);
  assert.equal((await selfDemote.json()).code, 'SELF_PROTECTED');

  const lockRes = await fx.request(`/admin/users/${fx.student.id}`, {
    method: 'PATCH',
    token: adminAuth.token,
    body: { locked: true },
  });
  assert.equal(lockRes.status, 200);
  const lockedBody = await lockRes.json();
  assert.equal(lockedBody.locked, true);
  assert.equal(lockedBody.role, 'STUDENT');

  const revokedMe = await fx.request('/me', { token: studentAuth.token });
  assert.equal(revokedMe.status, 401);
  assert.equal((await revokedMe.json()).code, 'UNAUTHENTICATED');

  const blockedLogin = await fx.request('/auth/login', {
    method: 'POST',
    body: { identifier: fx.student.email, password: fx.student.password },
  });
  assert.equal(blockedLogin.status, 403);
  assert.equal((await blockedLogin.json()).code, 'ACCOUNT_LOCKED');

  const unlockRes = await fx.request(`/admin/users/${fx.student.id}`, {
    method: 'PATCH',
    token: adminAuth.token,
    body: { locked: false },
  });
  assert.equal(unlockRes.status, 200);
  const unlockedBody = await unlockRes.json();
  assert.equal(unlockedBody.locked, false);
  assert.equal(unlockedBody.role, 'STUDENT');

  const loginAgain = await fx.login(fx.student);
  assert.equal(loginAgain.user.id, fx.student.id);
});

test('Đổi vai trò thu hồi phiên và chặn khi còn lớp phụ trách hoặc đăng ký bảo lưu', async (t) => {
  const ctx = await Ctx.start(t);
  const fx = await ctx.fixture(t);
  const freeStudent = await fx.createUser('STUDENT');
  const course = await fx.createClass({ isOpen: true });
  const [adminAuth, studentAuth, freeAuth] = await Promise.all([
    fx.login(fx.admin),
    fx.login(fx.student),
    fx.login(freeStudent),
  ]);

  const { facultyId } = await fx.createMajor();
  const promoteRes = await fx.request(`/admin/users/${freeStudent.id}`, {
    method: 'PATCH',
    token: adminAuth.token,
    body: { role: 'TEACHER', facultyId },
  });
  assert.equal(promoteRes.status, 200);
  const promoted = await promoteRes.json();
  assert.equal(promoted.role, 'TEACHER');
  assert.equal(promoted.locked, false);

  const revokedOld = await fx.request('/me', { token: freeAuth.token });
  assert.equal(revokedOld.status, 401);
  assert.equal((await revokedOld.json()).code, 'UNAUTHENTICATED');

  const relogin = await fx.login(freeStudent);
  assert.equal(relogin.user.role, 'TEACHER');

  const teacherRoleInUse = await fx.request(`/admin/users/${fx.teacher.id}`, {
    method: 'PATCH',
    token: adminAuth.token,
    body: { role: 'STUDENT' },
  });
  assert.equal(teacherRoleInUse.status, 409);
  assert.equal((await teacherRoleInUse.json()).code, 'ROLE_IN_USE');

  const enrollRes = await fx.request(`/classes/${course.id}/enrollment`, {
    method: 'POST',
    token: studentAuth.token,
  });
  assert.equal(enrollRes.status, 201);

  const activeEnrollInUse = await fx.request(`/admin/users/${fx.student.id}`, {
    method: 'PATCH',
    token: adminAuth.token,
    body: { role: 'TEACHER' },
  });
  assert.equal(activeEnrollInUse.status, 409);
  assert.equal((await activeEnrollInUse.json()).code, 'ROLE_IN_USE');

  const withdrawRes = await fx.request(`/classes/${course.id}/enrollment`, {
    method: 'DELETE',
    token: studentAuth.token,
  });
  assert.equal(withdrawRes.status, 200);

  const withdrawnEnrollInUse = await fx.request(`/admin/users/${fx.student.id}`, {
    method: 'PATCH',
    token: adminAuth.token,
    body: { role: 'TEACHER' },
  });
  assert.equal(withdrawnEnrollInUse.status, 409);
  assert.equal((await withdrawnEnrollInUse.json()).code, 'ROLE_IN_USE');
});

test('Phân công lại giảng viên cập nhật phạm vi lớp ngay và kiểm ràng buộc đối tượng', async (t) => {
  const ctx = await Ctx.start(t);
  const fx = await ctx.fixture(t);
  const newTeacher = await fx.createUser('TEACHER');
  const lockedTeacher = await fx.createUser('TEACHER', { locked: true });
  const course = await fx.createClass({ isOpen: false });
  const [adminAuth, oldTeacherAuth, newTeacherAuth] = await Promise.all([
    fx.login(fx.admin),
    fx.login(fx.teacher),
    fx.login(newTeacher),
  ]);

  const missingClass = await fx.request(`/admin/classes/${randomUUID()}/teacher`, {
    method: 'PUT',
    token: adminAuth.token,
    body: { teacherId: newTeacher.id },
  });
  assert.equal(missingClass.status, 404);
  assert.equal((await missingClass.json()).code, 'NOT_FOUND');

  const missingTeacher = await fx.request(`/admin/classes/${course.id}/teacher`, {
    method: 'PUT',
    token: adminAuth.token,
    body: { teacherId: randomUUID() },
  });
  assert.equal(missingTeacher.status, 404);
  assert.equal((await missingTeacher.json()).code, 'NOT_FOUND');

  for (const invalidTarget of [fx.student.id, fx.admin.id, lockedTeacher.id]) {
    const invalidRes = await fx.request(`/admin/classes/${course.id}/teacher`, {
      method: 'PUT',
      token: adminAuth.token,
      body: { teacherId: invalidTarget },
    });
    assert.equal(invalidRes.status, 409);
    assert.equal((await invalidRes.json()).code, 'INVALID_TEACHER');
  }

  const idempotentRes = await fx.request(`/admin/classes/${course.id}/teacher`, {
    method: 'PUT',
    token: adminAuth.token,
    body: { teacherId: fx.teacher.id },
  });
  assert.equal(idempotentRes.status, 200);
  assert.equal((await idempotentRes.json()).teacher.id, fx.teacher.id);

  const reassignRes = await fx.request(`/admin/classes/${course.id}/teacher`, {
    method: 'PUT',
    token: adminAuth.token,
    body: { teacherId: newTeacher.id },
  });
  assert.equal(reassignRes.status, 200);
  const reassigned = await reassignRes.json();
  assert.equal(reassigned.teacher.id, newTeacher.id);
  assert.equal(reassigned.publicationState, 'UNPUBLISHED');

  const oldTeacherGet = await fx.request(`/classes/${course.id}`, {
    token: oldTeacherAuth.token,
  });
  assert.equal(oldTeacherGet.status, 403);
  assert.equal((await oldTeacherGet.json()).code, 'FORBIDDEN');

  const oldTeacherReg = await fx.request(`/classes/${course.id}/registration`, {
    method: 'PUT',
    token: oldTeacherAuth.token,
    body: { isOpen: true },
  });
  assert.equal(oldTeacherReg.status, 403);
  assert.equal((await oldTeacherReg.json()).code, 'FORBIDDEN');

  const newTeacherGet = await fx.request(`/classes/${course.id}`, {
    token: newTeacherAuth.token,
  });
  assert.equal(newTeacherGet.status, 200);
  assert.equal((await newTeacherGet.json()).teacher.id, newTeacher.id);

  const newTeacherReg = await fx.request(`/classes/${course.id}/registration`, {
    method: 'PUT',
    token: newTeacherAuth.token,
    body: { isOpen: true },
  });
  assert.equal(newTeacherReg.status, 200);
  assert.equal((await newTeacherReg.json()).isOpen, true);

  const roleAfterReassign = await fx.request(`/admin/users/${fx.teacher.id}`, {
    method: 'PATCH',
    token: adminAuth.token,
    body: { role: 'ADMIN' },
  });
  assert.equal(roleAfterReassign.status, 200);
  assert.equal((await roleAfterReassign.json()).role, 'ADMIN');
});
