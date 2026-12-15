const bcrypt = require('bcryptjs');
const { HttpError } = require('../utils/http');
const { withTransaction, lockUser, lockClass } = require('./locking');
const { requireUser } = require('./permissions');
const { classDto } = require('./classes');

const HASH_COST = 12;
const userSelect = {
  id: true,
  code: true,
  email: true,
  fullName: true,
  phone: true,
  role: true,
  locked: true,
};

function handleUniqueError(error) {
  if (error.code !== 'P2002') throw error;
  const target = error.meta?.target;
  const field = Array.isArray(target) && target.length === 1 ? target[0] : target;
  if (field === 'email' || field === 'User_email_key') {
    throw new HttpError(409, 'Email này đã được sử dụng.', 'EMAIL_TAKEN');
  }
  if (field === 'code' || field === 'User_code_key') {
    throw new HttpError(409, 'Mã số này đã được sử dụng.', 'CODE_TAKEN');
  }
  throw error;
}

async function lockAdminAndTarget(tx, actor, targetId) {
  // requireUser khóa actor và kiểm lại phiên. Lấy khóa đối tượng theo thứ tự UUID.
  const actorId = actor?.id?.toLowerCase();
  const id = targetId.toLowerCase();
  if (actorId && id < actorId) await lockUser(tx, id);
  const admin = await requireUser(tx, actor, ['ADMIN']);
  if (id > admin.id) await lockUser(tx, id);
  return admin;
}

async function findUser(tx, id) {
  const user = await tx.user.findUnique({ where: { id }, select: userSelect });
  if (!user) throw new HttpError(404, 'Không tìm thấy tài khoản.', 'NOT_FOUND');
  return user;
}

function listUsers(actor, query = {}) {
  return withTransaction(async (tx) => {
    await requireUser(tx, actor, ['ADMIN']);
    const where = {};
    if (query.role !== undefined) where.role = query.role;
    if (query.locked !== undefined) {
      if (![true, false, 'true', 'false'].includes(query.locked)) {
        throw new HttpError(400, 'Trạng thái khóa không hợp lệ.', 'VALIDATION');
      }
      where.locked = query.locked === true || query.locked === 'true';
    }
    const q = query.q?.trim();
    if (q) {
      // Tìm chuỗi nguyên văn, kể cả dấu gạch dưới trong mã tài khoản.
      const contains = q.replace(/[\\%_]/g, '\\$&');
      where.OR = ['code', 'email', 'fullName'].map((field) => ({
        [field]: { contains, mode: 'insensitive' },
      }));
    }
    const items = await tx.user.findMany({
      where,
      select: userSelect,
      orderBy: { code: 'asc' },
    });
    return { items };
  });
}

async function createUser(actor, input) {
  if (!['TEACHER', 'ADMIN'].includes(input.role)) {
    throw new HttpError(400, 'Chỉ có thể cấp tài khoản giảng viên hoặc quản trị viên.', 'VALIDATION');
  }
  const passwordHash = await bcrypt.hash(input.password, HASH_COST);
  return withTransaction(async (tx) => {
    await requireUser(tx, actor, ['ADMIN']);
    return tx.user.create({
      data: {
        code: input.code.trim().toUpperCase(),
        email: input.email.trim().toLowerCase(),
        fullName: input.fullName.trim(),
        role: input.role,
        passwordHash,
      },
      select: userSelect,
    });
  }).catch(handleUniqueError);
}

function updateUser(actor, id, input) {
  return withTransaction(async (tx) => {
    const admin = await lockAdminAndTarget(tx, actor, id);
    const user = await findUser(tx, id);
    const roleChanged = input.role !== undefined && input.role !== user.role;
    const lockChanged = input.locked !== undefined && input.locked !== user.locked;
    if (user.id === admin.id && (roleChanged || input.locked === true)) {
      throw new HttpError(409, 'Bạn không thể tự khóa tài khoản hoặc thay đổi vai trò của mình.', 'SELF_PROTECTED');
    }
    if (!roleChanged && !lockChanged) return user;

    if (roleChanged) {
      const course = await tx.courseClass.findFirst({
        where: { teacherId: user.id },
        select: { id: true },
      });
      if (course) {
        throw new HttpError(409, 'Hãy phân công lại các lớp đang phụ trách trước khi đổi vai trò.', 'ROLE_IN_USE');
      }
      const enrollment = await tx.enrollment.findFirst({
        where: { studentId: user.id },
        select: { id: true },
      });
      if (enrollment) {
        throw new HttpError(409, 'Không thể đổi vai trò vì tài khoản còn dữ liệu đăng ký lớp, kể cả đăng ký đã rút được bảo lưu.', 'ROLE_IN_USE');
      }
    }

    const data = {};
    if (roleChanged) data.role = input.role;
    if (lockChanged) data.locked = input.locked;
    const updated = await tx.user.update({
      where: { id: user.id },
      data,
      select: userSelect,
    });
    if (roleChanged || (lockChanged && updated.locked)) {
      await tx.session.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    return updated;
  });
}

function assignTeacher(actor, id, teacherId) {
  return withTransaction(async (tx) => {
    const admin = await lockAdminAndTarget(tx, actor, teacherId);
    const course = await lockClass(tx, id);
    if (!course) throw new HttpError(404, 'Không tìm thấy lớp học phần.', 'NOT_FOUND');
    const teacher = await findUser(tx, teacherId);
    if (teacher.role !== 'TEACHER' || teacher.locked) {
      throw new HttpError(409, 'Hãy chọn tài khoản giảng viên đang hoạt động để phụ trách lớp.', 'INVALID_TEACHER');
    }
    const current = await tx.courseClass.findUnique({
      where: { id: course.id },
      select: { teacherId: true },
    });
    if (current.teacherId !== teacher.id) {
      await tx.classSession.updateMany({
        where: { classId: course.id, qrHash: { not: null } },
        data: { qrHash: null, qrExpiresAt: null, qrTeacherId: null },
      });
      await tx.courseClass.update({
        where: { id: course.id },
        data: { teacherId: teacher.id },
        select: { id: true },
      });
    }
    return classDto(tx, admin, course);
  });
}

module.exports = { listUsers, createUser, updateUser, assignTeacher };
