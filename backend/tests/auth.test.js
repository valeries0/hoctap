const test = require('node:test');
const assert = require('node:assert/strict');
const { Ctx } = require('./helpers');

test('Đăng ký tự cấp vai trò STUDENT, chuẩn hóa dữ liệu, chặn nâng quyền và trùng lặp', async (t) => {
  const ctx = await Ctx.start(t);
  const fx = await ctx.fixture(t);
  const { id: majorId } = await fx.createMajor();
  const code = `${fx.namespace}_sv1`;
  const email = `${fx.namespace}_SV1@Example.Test`;
  const password = 'MatKhau@123';

  const elevateAdmin = await fx.request('/auth/register', {
    method: 'POST',
    body: { majorId, code, email, fullName: 'Nguyễn Văn An', password, role: 'ADMIN' },
  });
  assert.equal(elevateAdmin.status, 400);
  assert.equal((await elevateAdmin.json()).code, 'VALIDATION');

  const elevateTeacher = await fx.request('/auth/register', {
    method: 'POST',
    body: { majorId, code, email, fullName: 'Nguyễn Văn An', password, role: 'TEACHER' },
  });
  assert.equal(elevateTeacher.status, 400);
  assert.equal((await elevateTeacher.json()).code, 'VALIDATION');

  const shortPassword = await fx.request('/auth/register', {
    method: 'POST',
    body: { majorId, code, email, fullName: 'Nguyễn Văn An', password: '1234567' },
  });
  assert.equal(shortPassword.status, 400);
  assert.equal((await shortPassword.json()).code, 'VALIDATION');

  const longPassword = await fx.request('/auth/register', {
    method: 'POST',
    body: { majorId, code, email, fullName: 'Nguyễn Văn An', password: 'á'.repeat(37) },
  });
  assert.equal(longPassword.status, 400);
  assert.equal((await longPassword.json()).code, 'VALIDATION');

  const createdRes = await fx.request('/auth/register', {
    method: 'POST',
    body: {
      majorId,
      code: `  ${code}  `,
      email: `  ${email}  `,
      fullName: '  Nguyễn Văn An  ',
      password,
    },
  });
  assert.equal(createdRes.status, 201);
  const created = await createdRes.json();
  assert.equal(created.token, undefined);
  assert.equal(created.approval, 'PENDING');
  assert.equal(created.user.role, 'STUDENT');
  assert.equal(created.user.code, code.toUpperCase());
  assert.equal(created.user.email, email.toLowerCase());
  assert.equal(created.user.fullName, 'Nguyễn Văn An');
  assert.equal(created.user.phone, null);
  assert.equal(created.user.locked, false);
  assert.equal('passwordHash' in created.user, false);

  const login = () => fx.request('/auth/login', { method: 'POST', body: { identifier: code, password } });
  const review = (token, approval) => fx.request('/admin/users/' + created.user.id, {
    token, method: 'PATCH', body: { approval },
  });
  assert.equal((await (await login()).json()).code, 'ACCOUNT_PENDING');
  assert.equal((await review((await fx.login(fx.teacher)).token, 'APPROVED')).status, 403);
  const { token } = await fx.login(fx.admin);
  const pending = await fx.request('/admin/users?approval=PENDING', { token });
  assert.ok((await pending.json()).items.some(row => row.id === created.user.id));
  assert.equal((await review(token, 'REJECTED')).status, 200);
  assert.equal((await (await login()).json()).code, 'ACCOUNT_REJECTED');
  assert.equal((await review(token, 'APPROVED')).status, 200);
  assert.equal((await review(token, 'REJECTED')).status, 409);
  assert.equal((await login()).status, 200);

  const dupEmail = await fx.request('/auth/register', {
    method: 'POST',
    body: {
      majorId,
      code: `${fx.namespace}_SV2`,
      email: email.toLowerCase(),
      fullName: 'Trần Văn B',
      password,
    },
  });
  assert.equal(dupEmail.status, 409);
  assert.equal((await dupEmail.json()).code, 'EMAIL_TAKEN');

  const dupCode = await fx.request('/auth/register', {
    method: 'POST',
    body: {
      majorId,
      code: code.toUpperCase(),
      email: `${fx.namespace}_sv2@example.test`,
      fullName: 'Trần Văn B',
      password,
    },
  });
  assert.equal(dupCode.status, 409);
  assert.equal((await dupCode.json()).code, 'CODE_TAKEN');
});

test('Đăng nhập bằng email hoặc mã số, báo lỗi chung khi sai và chặn tài khoản khóa', async (t) => {
  const ctx = await Ctx.start(t);
  const fx = await ctx.fixture(t);

  const byEmailRes = await fx.request('/auth/login', {
    method: 'POST',
    body: { identifier: ` ${fx.student.email.toUpperCase()} `, password: fx.student.password },
  });
  assert.equal(byEmailRes.status, 200);
  const byEmail = await byEmailRes.json();
  assert.equal(byEmail.user.id, fx.student.id);
  assert.equal('passwordHash' in byEmail.user, false);

  const byCodeRes = await fx.request('/auth/login', {
    method: 'POST',
    body: { identifier: ` ${fx.student.code.toLowerCase()} `, password: fx.student.password },
  });
  assert.equal(byCodeRes.status, 409);
  const { challenge } = await byCodeRes.json();
  assert.equal((await fx.request('/me', { token: challenge })).status, 401);
  assert.equal((await fx.request('/me', { token: byEmail.token })).status, 200);
  const replace = () => fx.request('/auth/replace-session', { method: 'POST', body: { challenge } });
  const responses = await Promise.all([replace(), replace()]);
  assert.deepEqual(responses.map(r => r.status).sort(), [200, 409]);
  const byCode = await responses.find(r => r.ok).json();
  assert.equal((await fx.request('/me', { token: byEmail.token })).status, 401);
  assert.equal((await fx.request('/me', { token: byCode.token })).status, 200);
  assert.equal(byCode.user.id, fx.student.id);
  assert.notEqual(byCode.token, byEmail.token);

  const wrongPassRes = await fx.request('/auth/login', {
    method: 'POST',
    body: { identifier: fx.student.email, password: 'SaiMatKhau@123' },
  });
  assert.equal(wrongPassRes.status, 401);
  const wrongPass = await wrongPassRes.json();
  assert.equal(wrongPass.code, 'INVALID_CREDENTIALS');

  const missingUserRes = await fx.request('/auth/login', {
    method: 'POST',
    body: { identifier: `${fx.namespace}_KHONG_CO`, password: 'SaiMatKhau@123' },
  });
  assert.equal(missingUserRes.status, 401);
  const missingUser = await missingUserRes.json();
  assert.equal(missingUser.code, 'INVALID_CREDENTIALS');
  assert.equal(missingUser.message, wrongPass.message);

  const lockedUser = await fx.createUser('STUDENT', { locked: true });
  const lockedWrongPass = await fx.request('/auth/login', {
    method: 'POST',
    body: { identifier: lockedUser.code, password: 'SaiMatKhau@123' },
  });
  assert.equal(lockedWrongPass.status, 401);
  assert.equal((await lockedWrongPass.json()).code, 'INVALID_CREDENTIALS');

  const lockedRightPass = await fx.request('/auth/login', {
    method: 'POST',
    body: { identifier: lockedUser.code, password: lockedUser.password },
  });
  assert.equal(lockedRightPass.status, 403);
  assert.equal((await lockedRightPass.json()).code, 'ACCOUNT_LOCKED');
});

test('PATCH /me không ghi đè trường vắng mặt, kiểm dữ liệu và trùng email', async (t) => {
  const ctx = await Ctx.start(t);
  const fx = await ctx.fixture(t);
  const session = await fx.login(fx.student);

  const emptyPatch = await fx.request('/me', {
    method: 'PATCH',
    token: session.token,
    body: {},
  });
  assert.equal(emptyPatch.status, 400);
  assert.equal((await emptyPatch.json()).code, 'VALIDATION');

  const forbiddenField = await fx.request('/me', {
    method: 'PATCH',
    token: session.token,
    body: { role: 'ADMIN' },
  });
  assert.equal(forbiddenField.status, 400);
  assert.equal((await forbiddenField.json()).code, 'VALIDATION');

  const badPhone = await fx.request('/me', {
    method: 'PATCH',
    token: session.token,
    body: { phone: '123-45' },
  });
  assert.equal(badPhone.status, 400);
  assert.equal((await badPhone.json()).code, 'VALIDATION');

  const updateBothRes = await fx.request('/me', {
    method: 'PATCH',
    token: session.token,
    body: { fullName: 'Trần Thị Bình', phone: '+84 912-345-678' },
  });
  assert.equal(updateBothRes.status, 200);
  const afterBoth = await updateBothRes.json();
  assert.equal(afterBoth.fullName, 'Trần Thị Bình');
  assert.equal(afterBoth.phone, '+84 912-345-678');
  assert.equal(afterBoth.email, fx.student.email);

  const updateNameOnlyRes = await fx.request('/me', {
    method: 'PATCH',
    token: session.token,
    body: { fullName: 'Trần Bình' },
  });
  assert.equal(updateNameOnlyRes.status, 200);
  const afterNameOnly = await updateNameOnlyRes.json();
  assert.equal(afterNameOnly.fullName, 'Trần Bình');
  assert.equal(afterNameOnly.phone, '+84 912-345-678');
  assert.equal(afterNameOnly.email, fx.student.email);

  const clearPhoneRes = await fx.request('/me', {
    method: 'PATCH',
    token: session.token,
    body: { phone: null },
  });
  assert.equal(clearPhoneRes.status, 200);
  const afterClearPhone = await clearPhoneRes.json();
  assert.equal(afterClearPhone.phone, null);
  assert.equal(afterClearPhone.fullName, 'Trần Bình');
  assert.equal(afterClearPhone.email, fx.student.email);

  const dupEmailRes = await fx.request('/me', {
    method: 'PATCH',
    token: session.token,
    body: { email: fx.teacher.email },
  });
  assert.equal(dupEmailRes.status, 409);
  assert.equal((await dupEmailRes.json()).code, 'EMAIL_TAKEN');
});

test('Đổi mật khẩu thu hồi mọi phiên đang hoạt động và yêu cầu mật khẩu mới', async (t) => {
  const ctx = await Ctx.start(t);
  const fx = await ctx.fixture(t);
  const sessionA = await fx.login(fx.student);

  const wrongCurrent = await fx.request('/me/password', {
    method: 'PUT',
    token: sessionA.token,
    body: { currentPassword: 'SaiMatKhau@999', newPassword: 'MatKhauMoi@123' },
  });
  assert.equal(wrongCurrent.status, 400);
  assert.equal((await wrongCurrent.json()).code, 'WRONG_PASSWORD');

  const stillValid = await fx.request('/me', { token: sessionA.token });
  assert.equal(stillValid.status, 200);

  const newPassword = 'MatKhauMoi@456';
  const changeRes = await fx.request('/me/password', {
    method: 'PUT',
    token: sessionA.token,
    body: { currentPassword: fx.student.password, newPassword },
  });
  assert.equal(changeRes.status, 200);
  assert.deepEqual(await changeRes.json(), { ok: true });

  const revokedA = await fx.request('/me', { token: sessionA.token });
  assert.equal(revokedA.status, 401);
  assert.equal((await revokedA.json()).code, 'UNAUTHENTICATED');

  const oldLogin = await fx.request('/auth/login', {
    method: 'POST',
    body: { identifier: fx.student.email, password: fx.student.password },
  });
  assert.equal(oldLogin.status, 401);
  assert.equal((await oldLogin.json()).code, 'INVALID_CREDENTIALS');

  const newLogin = await fx.request('/auth/login', {
    method: 'POST',
    body: { identifier: fx.student.email, password: newPassword },
  });
  assert.equal(newLogin.status, 200);
});

test('Đăng xuất chỉ thu hồi phiên hiện tại và từ chối body thừa', async (t) => {
  const ctx = await Ctx.start(t);
  const fx = await ctx.fixture(t);
  const sessionA = await fx.login(fx.student);

  const extraBody = await fx.request('/auth/logout', {
    method: 'POST',
    token: sessionA.token,
    body: { all: true },
  });
  assert.equal(extraBody.status, 400);
  assert.equal((await extraBody.json()).code, 'VALIDATION');

  const logoutRes = await fx.request('/auth/logout', {
    method: 'POST',
    token: sessionA.token,
  });
  assert.equal(logoutRes.status, 200);
  assert.deepEqual(await logoutRes.json(), { ok: true });

  const reuseMe = await fx.request('/me', { token: sessionA.token });
  assert.equal(reuseMe.status, 401);
  assert.equal((await reuseMe.json()).code, 'UNAUTHENTICATED');

  const reuseLogout = await fx.request('/auth/logout', {
    method: 'POST',
    token: sessionA.token,
  });
  assert.equal(reuseLogout.status, 401);
  assert.equal((await reuseLogout.json()).code, 'UNAUTHENTICATED');

  const sessionB = await fx.login(fx.student, fx.student.code);
  const otherSessionMe = await fx.request('/me', { token: sessionB.token });
  assert.equal(otherSessionMe.status, 200);
  assert.equal((await otherSessionMe.json()).id, fx.student.id);
});

test('Hồ sơ mở rộng riêng tư, giữ các trường vắng mặt và cho phép xóa bằng null', async (t) => {
  const ctx = await Ctx.start(t);
  const fx = await ctx.fixture(t);
  const { token } = await fx.login(fx.student);
  const admin = await fx.login(fx.admin);
  const patch = (body) => fx.request('/me/profile', { method: 'PATCH', token, body });

  assert.equal((await fx.request('/me/profile')).status, 401);
  assert.equal((await fx.request(`/me/profile?userId=${fx.student.id}`, { token: admin.token })).status, 400);
  for (const body of [{ major: 'A' }, { faculty: 'B' }, {}, { role: 'ADMIN' }, { id: fx.teacher.id }, { gender: 'X' }, { birthDate: '2001-02-29' },
    { identityIssuedOn: '2999-12-31' }, { identityNumber: '0000' }, { program: 'A'.repeat(251) }]) {
    assert.equal((await patch(body)).status, 400);
  }
  const input = { identityNumber: '000000000000', birthDate: '2004-02-29', specialization: 'Kỹ thuật', birthType: 'Trong nước' };
  const created = await patch(input);
  assert.equal(created.status, 200);
  assert.deepEqual(await created.json(), input);
  assert.equal((await patch({ identityIssuedOn: '2004-02-28' })).status, 400);
  const updated = await Promise.all([patch({ permanentAddress: '  Địa chỉ thử  ' }), patch({ specialization: null })]);
  assert.deepEqual(updated.map((item) => item.status), [200, 200]);
  const own = await fx.request('/me/profile', { token });
  assert.equal(own.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await own.json(), {
    identityNumber: input.identityNumber, birthDate: input.birthDate, birthType: input.birthType, permanentAddress: 'Địa chỉ thử',
  });
  assert.deepEqual(await (await fx.request('/me/profile', { token: admin.token })).json(), {});
  assert.equal('profile' in await (await fx.request('/me', { token })).json(), false);
  const { items } = await (await fx.request(`/admin/users?q=${fx.student.code}`, { token: admin.token })).json();
  assert.ok(items.some((user) => user.id === fx.student.id));
  assert.ok(items.every((user) => !('profile' in user)));
});

test('Đăng nhập đồng thời sau khi phiên hết hạn chỉ cấp một phiên, đăng xuất vô hiệu vé chuyển phiên', async t => {
  const ctx = await Ctx.start(t);
  const fx = await ctx.fixture(t);
  const { id: userId, code: identifier, password } = fx.teacher;
  await fx.prisma.session.create({ data: { userId, createdAt: new Date(Date.now() - 120000), expiresAt: new Date(Date.now() - 60000) } });
  const login = () => fx.request('/auth/login', { method: 'POST', body: { identifier, password } });
  const results = await Promise.all([login(), login()]);
  assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
  const { token } = await results.find(r => r.ok).json();
  const { challenge } = await results.find(r => !r.ok).json();
  const count = () => fx.prisma.session.count({ where: { userId, revokedAt: null } });
  assert.equal(await count(), 1);
  assert.equal((await fx.request('/auth/session', { token })).status, 204);
  assert.equal((await fx.request('/auth/logout', { method: 'POST', token })).status, 200);
  const stale = await fx.request('/auth/replace-session', { method: 'POST', body: { challenge } });
  assert.equal(stale.status, 409);
  assert.equal(await count(), 0);
});
