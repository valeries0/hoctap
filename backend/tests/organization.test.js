const test = require('node:test');
const assert = require('node:assert/strict');
const { Ctx } = require('./helpers');

async function setup(t) {
  const ctx = await Ctx.start(t);
  const fx = await ctx.fixture(t);
  const { token } = await fx.login(fx.admin);
  const a = await fx.createMajor();
  const b = await fx.createMajor();
  const assign = (id, body) => fx.request('/organization/users/' + id, { method: 'PUT', body, token });
  const room = { code: fx.namespace, cohort: 'K1', majorId: a.id, advisorId: fx.teacher.id };
  const create = (body, by = token) => fx.request('/organization/homerooms', { method: 'POST', body, token: by });
  const staff = { facultyId: a.facultyId, departmentId: null };
  assert.equal((await assign(fx.teacher.id, staff)).status, 200);
  return { fx, token, a, b, assign, room, create };
}

test('Cố vấn cùng khoa, sinh viên đúng ngành, chỉ người trong lớp xem được danh sách', async t => {
  const { fx, token, a, b, assign, room, create } = await setup(t);
  const student = (await fx.login(fx.student)).token;
  const teacher = (await fx.login(fx.teacher)).token;
  const outsider = (await fx.login(await fx.createUser('STUDENT'))).token;
  const roster = async token => (await (await fx.request('/homerooms', { token })).json()).items;
  assert.equal((await create(room, teacher)).status, 403);
  assert.equal((await fx.request('/organization', { token: student })).status, 403);
  assert.equal((await create({ ...room, majorId: b.id })).status, 409);
  const result = await create(room);
  assert.equal(result.status, 201);
  const { id: homeroomId } = await result.json();
  assert.equal((await assign(fx.student.id, { majorId: b.id, homeroomId })).status, 409);
  assert.equal((await assign(fx.student.id, { majorId: a.id, homeroomId })).status, 200);
  assert.equal((await assign(fx.teacher.id, { facultyId: b.facultyId, departmentId: null })).status, 409);
  assert.equal((await fx.request('/admin/users/' + fx.teacher.id, {
    method: 'PATCH', token, body: { locked: true },
  })).status, 409);
  assert.deepEqual(await roster(outsider), []);
  const [own] = await roster(student);
  assert.equal(own.faculty.id, a.facultyId);
  assert.deepEqual(Object.keys(own.students[0]).sort(), ['code', 'fullName', 'id']);
  assert.equal((await roster(teacher))[0].students[0].id, fx.student.id);
  const aff = await (await fx.request('/me/organization', { token: student })).json();
  assert.equal(aff.major.id, a.id);
  assert.equal(aff.faculty.id, a.facultyId);
  assert.equal((await assign(fx.student.id, { majorId: b.id, homeroomId: null })).status, 200);
  assert.deepEqual(await roster(student), []);
});

test('Cho dạy chéo khoa, từ chối gán giảng viên vào bộ môn ngoài khoa công tác', async t => {
  const { fx, token, a, b, assign } = await setup(t);
  const course = await fx.createClass();
  const dept = await fx.prisma.department.create({ data: { code: fx.namespace, name: 'Web', facultyId: b.facultyId } });
  const body = { departmentId: dept.id };
  assert.equal((await assign(fx.teacher.id, { ...body, facultyId: a.facultyId })).status, 409);
  const update = await fx.request('/organization/classes/' + course.id, { token, method: 'PUT', body });
  assert.equal(update.status, 200);
  const detail = await fx.request('/classes/' + course.id, { token: (await fx.login(fx.teacher)).token });
  const data = await detail.json();
  assert.equal(data.department.faculty.id, b.facultyId);
  assert.equal(data.teacher.id, fx.teacher.id);
});

test('Chuyển khoa và phân công cố vấn đồng thời không thể cùng thành công', async t => {
  const { fx, b, assign, room, create } = await setup(t);
  const other = (await fx.login(await fx.createUser('ADMIN'))).token;
  const [transfer, appointment] = await Promise.all([
    assign(fx.teacher.id, { facultyId: b.facultyId, departmentId: null }),
    create(room, other),
  ]);
  assert.ok([[200, 409], [409, 201]].some(([first, second]) =>
    transfer.status === first && appointment.status === second
  ));
});
