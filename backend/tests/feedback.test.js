const test = require('node:test');
const assert = require('node:assert/strict');
const { Ctx } = require('./helpers');

async function setup(t) {
  const ctx = await Ctx.start(t);
  const fx = await ctx.fixture(t);
  const faculty = await fx.prisma.faculty.create({ data: { code: fx.namespace, name: 'Khoa thử nghiệm' } });
  fx.trackFaculty(faculty.id);
  const department = await fx.prisma.department.create({
    data: { facultyId: faculty.id, code: fx.namespace, name: 'Bộ môn thử nghiệm' },
  });
  const staff = await fx.createUser('TEACHER');
  const blocked = await fx.createUser('TEACHER', { locked: true });
  const assign = (id, member) => fx.prisma.user.update({
    where: { id }, data: { facultyId: faculty.id, departments: { set: member ? [{ id: department.id }] : [] } },
  });
  for (const account of [fx.teacher, staff, blocked]) await assign(account.id, true);
  const login = async account => (await fx.login(account)).token;
  const student = await login(fx.student);
  const teacher = await login(fx.teacher);
  const colleague = await login(staff);
  const admin = await login(fx.admin);
  const target = 'DEPARTMENT:' + department.id;
  const form = { title: fx.namespace, topic: 'Học tập', target, body: 'Đề xuất mở thêm lớp' };
  return { ctx, fx, faculty, assign, staff, student, teacher, colleague, admin, form };
}

test('Gửi bộ môn, thông báo đúng người, kiểm quyền hiện tại và không trả lời hai lần', async t => {
  const { fx, teacher, colleague, student, admin, form, assign, staff } = await setup(t);
  const post = (token, body) => fx.request('/feedback', { method: 'POST', token, body });
  assert.equal((await post(admin, form)).status, 403);
  assert.equal((await post(student, { ...form, authorId: fx.teacher.id })).status, 400);
  assert.equal((await post(student, { ...form, body: ' ' })).status, 400);
  const created = await post(student, form);
  assert.equal(created.status, 201);
  const item = await created.json();
  const list = async (token, path = '/feedback') => (await (await fx.request(path, { token })).json()).items;
  const notices = async token => (await list(token, '/notifications')).filter(n => n.feedbackId === item.id);
  const reply = token => fx.request('/feedback/' + item.id + '/reply', { token, method: 'POST', body: { reply: 'Đã tiếp nhận.' } });
  assert.equal(await fx.prisma.feedbackNotice.count({ where: { feedbackId: item.id } }), 2);
  assert.equal((await list(admin)).some(record => record.id === item.id), false);
  assert.equal((await reply(admin)).status, 404);
  assert.equal((await reply(student)).status, 403);
  const [notice] = await notices(teacher);
  assert.equal(notice.type, 'FEEDBACK');
  const read = token => fx.request('/notifications/' + notice.id + '/read', { method: 'PUT', token });
  assert.equal((await read(student)).status, 404);
  assert.equal((await read(teacher)).status, 200);
  assert.ok((await notices(teacher))[0].readAt);
  assert.equal((await notices(colleague))[0].readAt, null);
  const replies = await Promise.all([reply(teacher), reply(colleague)]);
  assert.deepEqual(replies.map(r => r.status).sort(), [200, 409]);
  assert.equal((await notices(student))[0].type, 'REPLY');
  assert.equal((await list(student))[0].reply, 'Đã tiếp nhận.');
  await assign(staff.id, false);
  assert.deepEqual(await notices(colleague), []);
  assert.equal((await list(colleague)).some(record => record.id === item.id), false);
  assert.equal((await reply(colleague)).status, 404);
});

test('Giảng viên gửi khoa, hệ thống và tải tệp theo phạm vi được phép', async t => {
  const { ctx, fx, faculty, teacher, colleague, student, admin, form } = await setup(t);
  const upload = async filename => {
    const body = new FormData();
    for (const [name, value] of Object.entries({ ...form, target: 'FACULTY:' + faculty.id })) body.set(name, value);
    body.set('files', new Blob(['%PDF-1.4\n%%EOF']), filename);
    return ctx.request('/feedback', { method: 'POST', headers: { Authorization: 'Bearer ' + teacher }, body });
  };
  assert.equal((await upload('sai.png')).status, 400);
  const response = await upload('báo cáo.pdf');
  assert.equal(response.status, 201);
  const item = await response.json();
  assert.equal(item.files[0].name, 'báo cáo.pdf');
  assert.equal(item.files[0].data, undefined);
  const path = '/feedback/' + item.id + '/files/' + item.files[0].id;
  assert.equal((await fx.request(path, { token: student })).status, 404);
  assert.equal((await fx.request(path, { token: admin })).status, 404);
  const downloaded = await fx.request(path, { token: colleague });
  assert.equal(downloaded.status, 200);
  assert.match(downloaded.headers.get('content-disposition'), /^attachment/);
  assert.equal(await downloaded.text(), '%PDF-1.4\n%%EOF');
  const report = await fx.request('/feedback', { token: teacher, method: 'POST', body: { ...form, target: 'SYSTEM' } });
  assert.equal(report.status, 201);
  const { id } = await report.json();
  const answer = token => fx.request('/feedback/' + id + '/reply', { token, method: 'POST', body: { reply: 'Đã xử lý' } });
  assert.equal((await answer(colleague)).status, 404);
  assert.equal((await answer(admin)).status, 200);
});
