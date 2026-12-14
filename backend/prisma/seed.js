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

async function seed(namespaceOrOptions = {}, extraOptions = {}) {
  const options = typeof namespaceOrOptions === 'string'
    ? { ...extraOptions, namespace: namespaceOrOptions }
    : { ...namespaceOrOptions };

  const namespace = options.namespace ?? process.env.DEMO_NAMESPACE ?? DEFAULT_NAMESPACE;
  const password = resolvePassword(options.password ?? process.env.DEMO_PASSWORD);
  const passwordHash = await bcrypt.hash(password, HASH_COST);
  const dataset = buildDemoDataset(namespace, passwordHash);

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

      const usersCount = await insertManyIfAny(tx.user, usersToCreate);
      const classesCount = await insertManyIfAny(tx.courseClass, classesToCreate);
      const slotsCount = await insertManyIfAny(tx.scheduleSlot, slotsToCreate);
      const enrollmentsCount = await insertManyIfAny(tx.enrollment, enrollmentsToCreate);
      const sessionsCount = await insertManyIfAny(tx.classSession, sessionsToCreate);
      const attendancesCount = await insertManyIfAny(tx.attendance, attendancesToCreate);
      const componentsCount = await insertManyIfAny(tx.gradeComponent, componentsToCreate);
      const scoresCount = await insertManyIfAny(tx.score, scoresToCreate);
      const publicationsCount = await insertManyIfAny(tx.publication, publicationsToCreate);
      const resultsCount = await insertManyIfAny(tx.publicationResult, resultsToCreate);
      const notificationsCount = await insertManyIfAny(tx.notification, notificationsToCreate);

      return {
        users: usersCount,
        classes: classesCount,
        slots: slotsCount,
        enrollments: enrollmentsCount,
        sessions: sessionsCount,
        attendances: attendancesCount,
        components: componentsCount,
        scores: scoresCount,
        publications: publicationsCount,
        publicationResults: resultsCount,
        notifications: notificationsCount,
      };
    });

    return {
      namespace: dataset.namespace.raw,
      prefix: dataset.namespace.prefix,
      accounts: dataset.accounts,
      ids: {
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
      console.log(`Đã khởi tạo dữ liệu mẫu [${result.namespace}] (mới thêm: ${result.created.users} tài khoản, ${result.created.classes} lớp học phần).`);
      console.log(`Quản trị: ${result.accounts.admin.code} (${result.accounts.admin.email})`);
      console.log(`Giảng viên: ${result.accounts.teachers.map((t) => t.code).join(', ')}`);
      console.log(`Sinh viên: ${result.accounts.students.map((s) => s.code).join(', ')}`);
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
