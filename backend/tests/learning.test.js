const test = require('node:test');
const assert = require('node:assert/strict');
const { Ctx } = require('./helpers');

async function setup(t) {
  const ctx = await Ctx.start(t);
  const fx = await ctx.fixture(t);
  const token = async person => (await fx.login(person)).token;
  const teacher = await token(fx.teacher);
  const student = await token(fx.student);
  const other = await token(await fx.createUser('TEACHER'));
  const admin = await token(fx.admin);
  const upload = (path, auth, fields, data, filename) => {
    const body = new FormData();
    for (const [key, value] of Object.entries(fields)) body.set(key, value);
    if (data) body.set('file', new Blob([data]), filename);
    return ctx.request(path, { method: 'POST', headers: { Authorization: 'Bearer ' + auth }, body });
  };
  const list = async (path, auth = student) => {
    const res = await fx.request(path, { token: auth });
    assert.equal(res.status, 200);
    return (await res.json()).items;
  };
  return { fx, teacher, student, other, admin, upload, list };
}

test('Chỉ cố vấn đăng tin và chỉ thành viên hiện tại xem được tệp, thông báo', async t => {
  const { fx, teacher, student, other, upload, list } = await setup(t);
  const major = await fx.createMajor();
  const { prisma } = fx;
  await prisma.user.update({ where: { id: fx.teacher.id }, data: { facultyId: major.facultyId } });
  const room = await prisma.homeroom.create({
    data: { code: fx.namespace, advisorId: fx.teacher.id, majorId: major.id, cohort: 'K1' },
  });
  const assign = homeroomId => prisma.user.update({
    where: { id: fx.student.id }, data: { majorId: major.id, homeroomId },
  });
  await assign(room.id);
  const path = '/homerooms/' + room.id + '/announcements';
  const fields = { title: 'Họp lớp', message: 'Gặp mặt thứ hai' };
  for (const auth of [student, other]) assert.equal((await upload(path, auth, fields)).status, 403);
  assert.equal((await upload(path, teacher, fields, Buffer.alloc(10 * 1024 * 1024), 'a.pdf')).status, 413);
  const post = await upload(path, teacher, fields, '%PDF-1.4\n%%EOF', 'họp.pdf');
  assert.equal(post.status, 201);
  const item = await post.json();
  assert.equal(item.fileName, 'họp.pdf');
  assert.deepEqual(await list(path), [item]);
  assert.deepEqual(await list(path, other), []);
  const file = '/announcements/' + item.id + '/file';
  assert.equal(await (await fx.request(file, { token: student })).text(), '%PDF-1.4\n%%EOF');
  assert.equal((await fx.request(file, { token: other })).status, 404);
  const [notice] = await list('/notifications');
  assert.equal(notice.announcementId, item.id);
  assert.equal(notice.homeroomId, room.id);
  assert.equal(notice.kind, 'ANNOUNCEMENT');
  const unread = async () => (await (await fx.request('/dashboard', { token: student })).json()).unreadCount;
  assert.equal(await unread(), 1);
  const read = token => fx.request('/notifications/' + notice.id + '/read', { method: 'PUT', token });
  assert.equal((await read(other)).status, 404);
  assert.equal((await read(student)).status, 200);
  assert.equal(await unread(), 0);
  await assign(null);
  assert.deepEqual(await list('/notifications'), []);
  assert.equal((await fx.request(file, { token: student })).status, 404);
  assert.equal((await read(student)).status, 404);
});

test('Học liệu theo lớp, rút đăng ký, giới hạn quyền và thư viện dùng chung', async t => {
  const { fx, teacher, student, other, admin, upload, list } = await setup(t);
  const course = await fx.createClass();
  const { prisma } = fx;
  const enrollment = await prisma.enrollment.create({ data: { studentId: fx.student.id, classId: course.id } });
  const path = '/materials';
  const fields = { title: 'Giáo trình', message: 'Đọc chương 1', url: 'https://example.org/book' };
  const input = { ...fields, classId: course.id };
  assert.equal((await upload(path, student, input)).status, 403);
  assert.equal((await upload(path, teacher, fields)).status, 403);
  assert.equal((await upload(path, teacher, { ...input, url: 'javascript:alert(0)' })).status, 400);
  assert.equal((await upload(path, teacher, { ...input, url: '' })).status, 400);
  assert.equal((await upload(path, teacher, input, 'invalid', 'a.png')).status, 400);
  assert.equal((await upload(path, other, input)).status, 403);
  const data = 'x'.repeat(1024 * 1024) + 'nội dung';
  const post = await upload(path, teacher, input, data, 'doc.txt');
  assert.equal(post.status, 201);
  const item = await post.json();
  assert.equal(item.fileSize, Buffer.byteLength(data));
  assert.equal(item.class.code, course.code);
  assert.equal(item.url, fields.url);
  const byClass = path + '?classId=' + course.id;
  assert.deepEqual(await list(byClass), [item]);
  assert.deepEqual(await list(byClass, other), []);
  const file = path + '/' + item.id + '/file';
  const downloaded = await fx.request(file, { token: student });
  assert.match(downloaded.headers.get('content-disposition'), /^attachment/);
  assert.equal(await downloaded.text(), data);
  assert.equal((await fx.request(file, { token: other })).status, 404);
  assert.equal((await fx.request('/announcements/' + item.id + '/file', { token: student })).status, 404);
  const [notice] = await list('/notifications');
  assert.equal(notice.kind, 'MATERIAL');
  assert.equal(notice.materialId, item.id);
  await prisma.enrollment.update({ where: { id: enrollment.id }, data: { withdrawnAt: new Date() } });
  assert.deepEqual(await list(byClass), []);
  assert.deepEqual(await list('/notifications'), []);
  assert.equal((await fx.request(file, { token: student })).status, 404);
  const library = await upload(path, admin, fields, 'Bài tập', 'bai-tap.txt');
  assert.equal(library.status, 201);
  const saved = await library.json();
  assert.equal(saved.class, null);
  assert.ok((await list(path)).some(entry => entry.id === saved.id));
  assert.equal(await (await fx.request(path + '/' + saved.id + '/file', { token: student })).text(), 'Bài tập');
  assert.deepEqual(await list('/notifications'), []);
});
