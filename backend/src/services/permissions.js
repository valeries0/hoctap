const { HttpError } = require('../utils/http');
const { lockUser, lockClass } = require('./locking');

const userSelect = {
  id: true,
  code: true,
  email: true,
  fullName: true,
  phone: true,
  role: true,
  locked: true,
};

const classSelect = {
  id: true,
  code: true,
  name: true,
  semester: true,
  academicYear: true,
  startsOn: true,
  endsOn: true,
  credits: true,
  capacity: true,
  isOpen: true,
  teacherId: true,
  gradeVersion: true,
  publishedVersion: true,
  publishedAt: true,
  scheduledAt: true,
};

function unauthenticated() {
  return new HttpError(401, 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.', 'UNAUTHENTICATED');
}

async function requireUser(tx, actor, roles = ['STUDENT', 'TEACHER', 'ADMIN']) {
  if (!actor?.id || !actor.sessionId) throw unauthenticated();
  await lockUser(tx, actor.id);
  const [session] = await tx.$queryRaw`
    SELECT "expiresAt", "revokedAt" FROM "Session"
    WHERE "id" = ${actor.sessionId}::uuid AND "userId" = ${actor.id}::uuid
    FOR UPDATE
  `;
  if (!session || session.revokedAt !== null || session.expiresAt <= new Date()) {
    throw unauthenticated();
  }
  const user = await tx.user.findUnique({ where: { id: actor.id, approval: 'APPROVED' }, select: userSelect });
  if (!user || user.locked || user.role !== actor.role) throw unauthenticated();
  const allowed = Array.isArray(roles) ? roles : [roles];
  if (!allowed.includes(user.role)) {
    throw new HttpError(403, 'Bạn không có quyền thực hiện thao tác này.', 'FORBIDDEN');
  }
  return user;
}

async function requireClass(tx, classId) {
  const row = await lockClass(tx, classId);
  if (!row) throw new HttpError(404, 'Không tìm thấy lớp học phần.', 'NOT_FOUND');
  return tx.courseClass.findUnique({ where: { id: classId }, select: classSelect });
}

async function requireTeacher(tx, actor, classId) {
  const teacher = await requireUser(tx, actor, ['TEACHER']);
  const courseClass = await requireClass(tx, classId);
  if (courseClass.teacherId !== teacher.id) {
    throw new HttpError(403, 'Bạn không phụ trách lớp học phần này.', 'FORBIDDEN');
  }
  return courseClass;
}

async function requireEnrollment(tx, actor, classId) {
  const student = await requireUser(tx, actor, ['STUDENT']);
  await requireClass(tx, classId);
  const enrollment = await tx.enrollment.findUnique({
    where: { classId_studentId: { classId, studentId: student.id } },
    select: { id: true, classId: true, studentId: true, joinedAt: true, withdrawnAt: true },
  });
  if (!enrollment || enrollment.withdrawnAt !== null) {
    throw new HttpError(403, 'Bạn không còn đăng ký học lớp học phần này.', 'FORBIDDEN');
  }
  return enrollment;
}

module.exports = { requireClass, requireUser, requireTeacher, requireEnrollment };
