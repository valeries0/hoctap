const { demoLibrary } = require('./demoLibrary');
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');
const { DEFAULT_NAMESPACE, buildDemoDataset } = require('./demoData');

const HASH_COST = 12;

function resolvePassword(password) {
  if (typeof password !== 'string' || password.length < 8) {
    throw new Error('Cần biến môi trường DEMO_PASSWORD (từ 8 ký tự trở lên) để chạy seed.');
  }
  if (Buffer.byteLength(password, 'utf8') > 72) {
    throw new Error('DEMO_PASSWORD không được vượt quá 72 byte.');
  }
  return password;
}

async function insertManyIfAny(delegate, rows) {
  if (rows.length === 0) return 0;
  const result = await delegate.createMany({
    data: rows,
    skipDuplicates: true,
  });
  return result.count;
}

// Nâng cấp dữ liệu từ trước khi có cơ cấu đào tạo. Chỉ gắn các bản ghi mẫu
// còn trống trong lần đầu tạo khoa, không gắn lại khi người dùng đã gỡ phân công.
async function linkLegacyStaffAndClasses(tx, dataset, existingUserIds, existingClassIds) {
  const linked = [];
  for (const { id, facultyId } of dataset.users.filter(u => u.role === 'TEACHER' && existingUserIds.has(u.id))) {
    const { count } = await tx.user.updateMany({
      where: { id, role: 'TEACHER', facultyId: null }, data: { facultyId },
    });
    if (count) linked.push(id);
  }
  for (const { id: departmentId } of dataset.departments) {
    const courses = dataset.classes.filter(c => c.departmentId === departmentId && existingClassIds.has(c.id));
    if (courses.length) {
      await tx.courseClass.updateMany({
        where: { id: { in: courses.map(c => c.id) }, departmentId: null },
        data: { departmentId },
      });
    }
  }
  return linked;
}

async function seed(namespaceOrOptions = {}, extraOptions = {}) {
  const options = typeof namespaceOrOptions === 'string'
    ? { ...extraOptions, namespace: namespaceOrOptions }
    : { ...namespaceOrOptions };

  const namespace = options.namespace ?? process.env.DEMO_NAMESPACE ?? DEFAULT_NAMESPACE;
  const password = resolvePassword(options.password ?? process.env.DEMO_PASSWORD);
  const passwordHash = await bcrypt.hash(password, HASH_COST);
  const dataset = buildDemoDataset(namespace, passwordHash, options.expanded ?? true);
  const library = demoLibrary(dataset);

  const externalPrisma = options.prisma;
  const prisma = externalPrisma ?? new PrismaClient();

  try {
    const created = await prisma.$transaction(async (tx) => {
      const userIds = dataset.users.map((item) => item.id);
      const classIds = dataset.classes.map((item) => item.id);

      const [existingUsers, existingClasses] = await Promise.all([
        tx.user.findMany({ where: { id: { in: userIds } }, select: { id: true } }),
        tx.courseClass.findMany({ where: { id: { in: classIds } }, select: { id: true } }),
      ]);

      const existingUserIds = new Set(existingUsers.map((item) => item.id));
      const existingClassIds = new Set(existingClasses.map((item) => item.id));

      const usersToCreate = dataset.users.filter((item) => !existingUserIds.has(item.id));
      const classesToCreate = dataset.classes.filter((item) => !existingClassIds.has(item.id));
      const newClassIds = new Set(classesToCreate.map((item) => item.id));

      const slotsToCreate = dataset.slots.filter((item) => newClassIds.has(item.classId));
      const enrollmentsToCreate = dataset.enrollments.filter((item) => newClassIds.has(item.classId));
      const sessionsToCreate = dataset.sessions.filter((item) => newClassIds.has(item.classId));
      const attendancesToCreate = dataset.attendances.filter((item) => newClassIds.has(item.classId));
      const componentsToCreate = dataset.components.filter((item) => newClassIds.has(item.classId));
      const scoresToCreate = dataset.scores.filter((item) => newClassIds.has(item.classId));
      const publicationsToCreate = dataset.publications.filter((item) => newClassIds.has(item.classId));
      const resultsToCreate = dataset.publicationResults.filter((item) => newClassIds.has(item.classId));
      const newResultIds = new Set(resultsToCreate.map((item) => item.id));
      const notificationsToCreate = dataset.notifications.filter((item) => newResultIds.has(item.resultId));

      const legacy = !await tx.faculty.findUnique({ where: { id: dataset.faculties[0].id } });
      const facultiesCount = await insertManyIfAny(tx.faculty, dataset.faculties);
      const majorsCount = await insertManyIfAny(tx.major, dataset.majors);
      const departmentsCount = await insertManyIfAny(tx.department, dataset.departments);
      const staffCount = await insertManyIfAny(tx.user, usersToCreate.filter(u => u.role !== 'STUDENT'));
      const linked = legacy ? await linkLegacyStaffAndClasses(tx, dataset, existingUserIds, existingClassIds) : [];
      const assignable = new Set([...linked, ...usersToCreate.filter(u => u.role === 'TEACHER').map(u => u.id)]);
      for (const { id } of dataset.departments) {
        const connect = dataset.memberships
          .filter(link => link.departmentId === id && assignable.has(link.teacherId))
          .map(link => ({ id: link.teacherId }));
        if (connect.length) await tx.department.update({ where: { id }, data: { teachers: { connect } } });
      }

      // Tôn trọng các thay đổi vai trò, khoa và cố vấn đã lưu ở bản demo cũ.
      const teachers = await tx.user.findMany({
        where: { id: { in: userIds }, role: 'TEACHER', locked: false },
        select: { id: true, facultyId: true },
        orderBy: { code: 'asc' },
      });
      const rooms = [];
      for (const room of dataset.homerooms) {
        const major = dataset.majors.find(m => m.id === room.majorId);
        const available = teachers.filter(t => t.facultyId === major.facultyId);
        const advisor = available.find(t => t.id === room.advisorId) ?? available[0];
        if (advisor) rooms.push({ ...room, advisorId: advisor.id });
      }
      const homeroomsCount = await insertManyIfAny(tx.homeroom, rooms);
      const savedRooms = await tx.homeroom.findMany({
        where: { id: { in: dataset.homerooms.map(r => r.id) } },
        select: { id: true, majorId: true },
      });
      const students = usersToCreate.filter(u => u.role === 'STUDENT').map(student => {
        const match = savedRooms.some(r => r.id === student.homeroomId && r.majorId === student.majorId);
        return match ? student : { ...student, homeroomId: null };
      });
      const usersCount = staffCount + await insertManyIfAny(tx.user, students);
      if (legacy && existingUserIds.size) {
        for (const room of dataset.homerooms) {
          const ids = dataset.users.filter(u => u.homeroomId === room.id && existingUserIds.has(u.id)).map(u => u.id);
          const match = savedRooms.some(r => r.id === room.id && r.majorId === room.majorId);
          await tx.user.updateMany({
            where: { id: { in: ids }, role: 'STUDENT', majorId: null, homeroomId: null },
            data: { majorId: room.majorId, homeroomId: match ? room.id : null },
          });
        }
      }
      // Không khôi phục các trường người dùng đã xóa khi chạy seed lần sau.
      if (facultiesCount && existingUserIds.size) {
        for (const u of dataset.users.filter(u => existingUserIds.has(u.id))) {
          await tx.user.updateMany({
            where: { id: u.id, role: u.role, fullName: u.fullName, profile: { equals: {} } },
            data: { profile: u.profile },
          });
        }
      }
      const { rate } = await tx.tuitionRate.findUniqueOrThrow({ where: { id: 1 } });
      const payments = require('./campus').paymentHistory(dataset, students, enrollmentsToCreate, rate);
      const paymentsCount = await insertManyIfAny(tx.tuitionPayment, payments);
      const classesCount = await insertManyIfAny(tx.courseClass, classesToCreate);
      // Dùng ngày kết thúc thực tế, giữ nguyên lịch đã tạo thủ công.
      const examClasses = await tx.courseClass.findMany({
        where: { id: { in: classIds }, exams: { none: {} } },
        select: { id: true, teacherId: true, endsOn: true, publishedAt: true }, orderBy: { code: 'asc' },
      });
      const exams = require('./demoExams')(examClasses, dataset.enrollments, namespace);
      const examsCount = await insertManyIfAny(tx.exam, exams);
      const slotsCount = await insertManyIfAny(tx.scheduleSlot, slotsToCreate);
      const enrollmentsCount = await insertManyIfAny(tx.enrollment, enrollmentsToCreate);
      const sessionsCount = await insertManyIfAny(tx.classSession, sessionsToCreate);
      const attendancesCount = await insertManyIfAny(tx.attendance, attendancesToCreate);
      const componentsCount = await insertManyIfAny(tx.gradeComponent, componentsToCreate);
      const scoresCount = await insertManyIfAny(tx.score, scoresToCreate);
      const publicationsCount = await insertManyIfAny(tx.publication, publicationsToCreate);
      const resultsCount = await insertManyIfAny(tx.publicationResult, resultsToCreate);
      const notificationsCount = await insertManyIfAny(tx.notification, notificationsToCreate);
      const libraryCount = await insertManyIfAny(tx.learningPost, library.map(({ data, ...item }) => item));
      await insertManyIfAny(tx.learningChunk, library.map(({ id, data }) => ({ postId: id, position: 0, data })));

      return {
        payments: paymentsCount,
        faculties: facultiesCount,
        majors: majorsCount,
        departments: departmentsCount,
        homerooms: homeroomsCount,
        users: usersCount,
        classes: classesCount,
        exams: examsCount,
        slots: slotsCount,
        enrollments: enrollmentsCount,
        sessions: sessionsCount,
        attendances: attendancesCount,
        components: componentsCount,
        scores: scoresCount,
        publications: publicationsCount,
        publicationResults: resultsCount,
        notifications: notificationsCount,
        library: libraryCount,
      };
    }, { timeout: 120000 });

    return {
      namespace: dataset.namespace.raw,
      prefix: dataset.namespace.prefix,
      accounts: dataset.accounts,
      ids: {
        faculties: dataset.faculties.map(item => item.id),
        majors: dataset.majors.map(item => item.id),
        departments: dataset.departments.map(item => item.id),
        homerooms: dataset.homerooms.map(item => item.id),
        users: dataset.users.map((item) => item.id),
        classes: dataset.classes.map((item) => item.id),
        slots: dataset.slots.map((item) => item.id),
        enrollments: dataset.enrollments.map((item) => item.id),
        sessions: dataset.sessions.map((item) => item.id),
        attendances: dataset.attendances.map((item) => item.id),
        components: dataset.components.map((item) => item.id),
        scores: dataset.scores.map((item) => item.id),
        publications: dataset.publications.map((item) => item.id),
        publicationResults: dataset.publicationResults.map((item) => item.id),
        notifications: dataset.notifications.map((item) => item.id),
        library: library.map(item => item.id),
      },
      created,
    };
  } finally {
    if (!externalPrisma) {
      await prisma.$disconnect();
    }
  }
}

if (require.main === module) {
  require('dotenv').config({ quiet: true });
  seed()
    .then((result) => {
      console.log(`Đã khởi tạo dữ liệu mẫu [${result.namespace}] (mới thêm ${result.created.users} tài khoản, ${result.created.classes} lớp học phần, ${result.created.exams} lịch thi, ${result.created.faculties} khoa, ${result.created.majors} ngành, ${result.created.departments} bộ môn và ${result.created.homerooms} lớp hành chính).`);
      console.log(`Quản trị: ${result.accounts.admin.code} (${result.accounts.admin.email})`);
      console.log(`Giảng viên: ${result.accounts.teachers.length}`);
      console.log(`Sinh viên: ${result.accounts.students.length}`);
    })
    .catch((error) => {
      console.error(`Lỗi khởi tạo dữ liệu mẫu: ${error.message}`);
      process.exitCode = 1;
    });
}

module.exports = {
  seed,
  DEFAULT_NAMESPACE,
  buildDemoDataset,
};
