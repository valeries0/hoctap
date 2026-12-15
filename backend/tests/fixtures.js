const { randomBytes } = require('node:crypto');
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');

function assertTestDatabase() {
  const value = process.env.DATABASE_URL;
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error('Cần DATABASE_URL hợp lệ cho cơ sở dữ liệu kiểm thử.');
  }
  const schemas = url.searchParams.getAll('schema');
  if (!['postgres:', 'postgresql:'].includes(url.protocol) ||
      schemas.length !== 1 || schemas[0] !== 'webkit_test') {
    throw new Error('Chỉ được ghi dữ liệu kiểm thử vào schema webkit_test.');
  }
  return value;
}

function minuteOfDay(time) {
  const [hour, minute] = time.split(':').map(Number);
  return hour * 60 + minute;
}

async function removeFixture(tx, userIds, classIds, facultyIds) {
  const users = { in: [...userIds] };
  // Lớp tạo qua giao diện không đi qua createClass. Lớp đã phân công lại
  // vẫn được nhận diện nhờ ID lưu khi tạo hoặc khi nhận phản hồi HTTP.
  const owned = await tx.courseClass.findMany({
    where: { teacherId: users },
    select: { id: true },
  });
  const classes = { in: [...new Set([...classIds, ...owned.map(row => row.id)])] };
  const byClass = { classId: classes };
  const enrollment = { OR: [byClass, { studentId: users }] };
  const publication = { OR: [byClass, { publisherId: users }] };
  const result = { OR: [byClass, { enrollment }, { publication }] };
  const studentRecord = { OR: [byClass, { enrollment }] };

  await tx.learningPost.deleteMany({ where: { authorId: users } });
  await tx.notification.deleteMany({ where: { OR: [{ userId: users }, { result }] } });
  await tx.publicationResult.deleteMany({ where: result });
  await tx.publication.deleteMany({ where: publication });
  await tx.score.deleteMany({ where: studentRecord });
  await tx.attendance.deleteMany({ where: studentRecord });
  await tx.gradeComponent.deleteMany({ where: byClass });
  await tx.classSession.deleteMany({ where: byClass });
  await tx.enrollment.deleteMany({ where: enrollment });
  await tx.tuitionPayment.deleteMany({ where: { studentId: users } });
  await tx.scheduleSlot.deleteMany({ where: byClass });
  await tx.courseClass.deleteMany({ where: { id: classes } });
  await tx.session.deleteMany({ where: { userId: users } });
  await tx.feedback.deleteMany({ where: { OR: [{ authorId: users }, { responderId: users }] } });
  await tx.user.updateMany({ where: { id: users, homeroomId: { not: null } }, data: { homeroomId: null } });
  await tx.homeroom.deleteMany({ where: { advisorId: users } });
  await tx.user.deleteMany({ where: { id: users } });
  const facultyId = { in: [...facultyIds] };
  await tx.department.deleteMany({ where: { facultyId } });
  await tx.major.deleteMany({ where: { facultyId } });
  await tx.faculty.deleteMany({ where: { id: facultyId } });
}

// Truyền Ctx cho node:test hoặc URL kết thúc bằng /api cho Playwright.
// Khi không truyền đối số, dùng máy chủ Express của cấu hình Playwright.
async function createFixture(ctx = 'http://localhost:4000/api') {
  const datasourceUrl = assertTestDatabase();
  const prisma = new PrismaClient({ datasourceUrl });
  const namespace = 'WK' + randomBytes(8).toString('hex').toUpperCase();
  const userIds = new Set();
  const facultyIds = new Set();
  const trackFaculty = id => facultyIds.add(id);
  const classIds = new Set();
  let sequence = 0;
  let closed = false;
  let cleaning;

  function checkDatabase() {
    if (closed) throw new Error('Dữ liệu kiểm thử đã được dọn.');
    if (assertTestDatabase() !== datasourceUrl) {
      throw new Error('DATABASE_URL đã thay đổi trong khi kiểm thử.');
    }
  }

  function nextCode(kind) {
    sequence += 1;
    return `${namespace}_${kind}${sequence}`;
  }

  function trackUser(id) {
    checkDatabase();
    if (typeof id !== 'string' || !id) throw new Error('Thiếu ID tài khoản kiểm thử.');
    userIds.add(id);
    return id;
  }

  function trackClass(id) {
    checkDatabase();
    if (typeof id !== 'string' || !id) throw new Error('Thiếu ID lớp kiểm thử.');
    classIds.add(id);
    return id;
  }

  async function createMajor() {
    checkDatabase();
    const code = nextCode('M');
    const faculty = await prisma.faculty.create({ data: { code, name: 'Khoa ' + code } });
    trackFaculty(faculty.id);
    return prisma.major.create({ data: { code, name: 'Ngành ' + code, facultyId: faculty.id } });
  }

  async function createUser(role = 'STUDENT', overrides = {}) {
    checkDatabase();
    const code = (overrides.code ?? nextCode(role[0])).trim().toUpperCase();
    const password = overrides.password ?? randomBytes(18).toString('base64url');
    const passwordHash = await bcrypt.hash(password, 10);
    checkDatabase();
    const user = await prisma.user.create({
      data: {
        code,
        email: (overrides.email ?? `${code}@example.test`).trim().toLowerCase(),
        fullName: overrides.fullName ?? `Kiểm thử ${code}`,
        phone: overrides.phone ?? null,
        locked: overrides.locked ?? false,
        role,
        passwordHash,
      },
      select: {
        id: true, code: true, email: true, fullName: true,
        phone: true, role: true, locked: true,
      },
    });
    userIds.add(user.id);
    return { ...user, password };
  }

  let teacher;

  async function createClass(overrides = {}) {
    checkDatabase();
    const code = (overrides.code ?? nextCode('C')).trim().toUpperCase();
    const slots = overrides.slots ?? [{ weekday: 1, start: '08:00', end: '09:30' }];
    const course = await prisma.courseClass.create({
      data: {
        code,
        name: overrides.name ?? `Học phần ${code}`,
        semester: overrides.semester ?? 'HK1',
        academicYear: overrides.academicYear ?? '2026-2027',
        startsOn: new Date(overrides.startsOn ?? '2026-09-01'),
        endsOn: new Date(overrides.endsOn ?? '2026-12-31'),
        credits: overrides.credits ?? 3,
        capacity: overrides.capacity ?? 30,
        isOpen: overrides.isOpen ?? false,
        teacherId: overrides.teacherId ?? teacher.id,
        slots: {
          create: slots.map(slot => ({
            weekday: slot.weekday,
            startMinute: slot.startMinute ?? minuteOfDay(slot.start),
            endMinute: slot.endMinute ?? minuteOfDay(slot.end),
          })),
        },
      },
      include: { slots: true },
    });
    classIds.add(course.id);
    return course;
  }

  // request(path, { token, method, body, headers }) trả Response như Ctx.request.
  async function request(path, options = {}) {
    checkDatabase();
    const { token, body, ...init } = options;
    const headers = new Headers(init.headers);
    if (token) headers.set('Authorization', `Bearer ${token}`);
    if (body !== undefined) {
      headers.set('Content-Type', 'application/json');
      init.body = typeof body === 'string' ? body : JSON.stringify(body);
    }
    init.headers = headers;
    const response = typeof ctx === 'string'
      ? await fetch(ctx.replace(/\/$/, '') + path, init)
      : await ctx.request(path, init);
    if (response.status === 201 && init.method?.toUpperCase() === 'POST') {
      const route = path.split('?')[0].replace(/\/$/, '');
      if (route === '/auth/register' || route === '/admin/users' || route === '/classes') {
        const created = await response.clone().json();
        if (route === '/classes') trackClass(created.id);
        else trackUser(route === '/auth/register' ? created.user.id : created.id);
      }
    }
    return response;
  }

  async function login(account, identifier = account.email) {
    let response = await request('/auth/login', {
      method: 'POST',
      body: { identifier, password: account.password },
    });
    if (response.status === 409) {
      const { challenge } = await response.json();
      if (challenge) response = await request('/auth/replace-session', { method: 'POST', body: { challenge } });
    }
    if (response.status !== 200) {
      throw new Error(`Đăng nhập tài khoản kiểm thử thất bại (HTTP ${response.status}).`);
    }
    return response.json();
  }

  async function cleanup() {
    if (closed) return;
    if (cleaning) return cleaning;
    checkDatabase();
    cleaning = prisma.$transaction(tx => removeFixture(tx, userIds, classIds, facultyIds))
      .then(() => { closed = true; })
      .finally(async () => {
        cleaning = undefined;
        await prisma.$disconnect();
      });
    return cleaning;
  }

  try {
    const [database] = await prisma.$queryRaw`SELECT current_schema()::text AS name`;
    if (database?.name !== 'webkit_test') {
      throw new Error('Kết nối Prisma không sử dụng schema webkit_test.');
    }
    const admin = await createUser('ADMIN');
    teacher = await createUser('TEACHER');
    const student = await createUser('STUDENT');
    return {
      namespace, prisma, admin, teacher, student,
      createMajor, createUser, createClass, trackUser, trackClass, trackFaculty, login, request, cleanup,
    };
  } catch (error) {
    if (userIds.size) await cleanup();
    else await prisma.$disconnect();
    throw error;
  }
}

module.exports = { createFixture, assertTestDatabase };
