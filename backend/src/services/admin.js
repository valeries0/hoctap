const { randomBytes, createHash } = require('node:crypto');
const { search } = require('./search');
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
  approval: true,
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
    if (query.approval) where.approval = query.approval;
    if (query.role !== undefined) where.role = query.role;
    if (query.locked !== undefined) {
      if (![true, false, 'true', 'false'].includes(query.locked)) {
        throw new HttpError(400, 'Trạng thái khóa không hợp lệ.', 'VALIDATION');
      }
      where.locked = query.locked === true || query.locked === 'true';
    }
    const q = query.q?.trim();
    const items = await tx.user.findMany({
      where,
      select: { ...userSelect, major: { select: { name: true } } },
      orderBy: { code: 'asc' },
    });
    return { items: search(items, q, u => [u.code, u.email, u.fullName]) };
  });
}

async function affiliation(tx, input) {
  if (input.role === 'TEACHER' && input.facultyId && !input.majorId &&
      await tx.faculty.findUnique({ where: { id: input.facultyId } })) return { facultyId: input.facultyId };
  if (input.role === 'STUDENT' && input.majorId && !input.facultyId &&
      await tx.major.findUnique({ where: { id: input.majorId } })) return { majorId: input.majorId };
  if (input.role === 'ADMIN' && !input.majorId && !input.facultyId) return {};
  throw new HttpError(400, 'Chọn khoa cho giảng viên hoặc ngành cho sinh viên.', 'VALIDATION');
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
        ...await affiliation(tx, input),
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
    if (input.approval) {
      if (user.role !== 'STUDENT' || user.approval === 'APPROVED' || user.approval === input.approval) {
        throw new HttpError(409, 'Yêu cầu đã được xử lý. Hãy tải lại danh sách.', 'ALREADY_REVIEWED');
      }
      return tx.user.update({ where: { id }, data: { approval: input.approval }, select: userSelect });
    }
    if (user.approval !== 'APPROVED') {
      throw new HttpError(409, 'Cần duyệt hồ sơ trước khi thay đổi tài khoản.', 'REVIEW_REQUIRED');
    }
    const roleChanged = input.role !== undefined && input.role !== user.role;
    const lockChanged = input.locked !== undefined && input.locked !== user.locked;
    if (user.id === admin.id && (roleChanged || input.locked === true)) {
      throw new HttpError(409, 'Bạn không thể tự khóa tài khoản hoặc thay đổi vai trò của mình.', 'SELF_PROTECTED');
    }
    if (!roleChanged && (input.facultyId || input.majorId)) {
      throw new HttpError(400, 'Dùng chức năng Tổ chức đào tạo để thay đổi đơn vị.', 'VALIDATION');
    }
    if (!roleChanged && !lockChanged) return user;

    if ((roleChanged || input.locked === true) && await tx.homeroom.count({ where: { advisorId: id } })) {
      throw new HttpError(409, 'Hãy chuyển cố vấn lớp hành chính trước khi khóa hoặc đổi vai trò.', 'ROLE_IN_USE');
    }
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

    const data = { resetHash: null, resetExpiresAt: null };
    if (roleChanged) Object.assign(data, {
      role: input.role, majorId: null, homeroomId: null, facultyId: null, departments: { set: [] },
      ...await affiliation(tx, input),
    });
    if (lockChanged) data.locked = input.locked;
    const updated = await tx.user.update({
      where: { id: user.id },
      data,
      select: userSelect,
    });
    if (roleChanged || (lockChanged && updated.locked)) {
      await tx.courseClass.updateMany({
        where: { teacherId: id, scheduledAt: { not: null } }, data: { scheduledAt: null },
      });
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

function issueReset(actor, id) {
  return withTransaction(async tx => {
    await lockAdminAndTarget(tx, actor, id);
    const user = await findUser(tx, id);
    if (user.role === 'ADMIN' || user.locked || user.approval !== 'APPROVED') {
      throw new HttpError(409, 'Chỉ cấp liên kết cho sinh viên hoặc giảng viên đang hoạt động.', 'RESET_UNAVAILABLE');
    }
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
    await tx.user.update({
      where: { id },
      data: { resetHash: createHash('sha256').update(token).digest('hex'), resetExpiresAt: expiresAt },
      select: { id: true },
    });
    return { token, expiresAt };
  });
}

module.exports = { issueReset, listUsers, createUser, updateUser, assignTeacher };
