const { randomBytes, createHash } = require('node:crypto');
const { HttpError } = require('../utils/http');
const { withTransaction } = require('./locking');
const { requireTeacher, requireEnrollment } = require('./permissions');
const { dateString } = require('./schedule');

const digest = token => createHash('sha256').update(token).digest('hex');
const expired = () => new HttpError(410, 'Mã QR không hợp lệ, đã đóng hoặc hết hạn. Hãy quét lại mã mới.', 'QR_EXPIRED');

function issue(actor, classId, sessionId) {
  return withTransaction(async tx => {
    const course = await requireTeacher(tx, actor, classId);
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + 5 * 60_000);
    const result = await tx.classSession.updateMany({
      where: { id: sessionId, classId },
      data: { qrHash: digest(token), qrExpiresAt: expiresAt, qrTeacherId: actor.id },
    });
    if (!result.count) throw new HttpError(404, 'Không tìm thấy buổi học.', 'NOT_FOUND');
    return { token, expiresAt, code: course.code, name: course.name };
  });
}

function close(actor, classId, sessionId, token) {
  return withTransaction(async tx => {
    await requireTeacher(tx, actor, classId);
    // Đóng cửa sổ cũ không được thu hồi mã vừa cấp từ thiết bị khác.
    await tx.classSession.updateMany({
      where: { id: sessionId, classId, qrHash: digest(token) },
      data: { qrHash: null, qrExpiresAt: null, qrTeacherId: null },
    });
    return { ok: true };
  });
}

function checkIn(actor, token, confirm) {
  return withTransaction(async tx => {
    const qrHash = digest(token);
    const target = await tx.classSession.findUnique({ where: { qrHash }, select: { classId: true } });
    if (!target) throw expired();
    const { classId } = target;
    const enrollment = await requireEnrollment(tx, actor, classId);
    // Đọc lại sau khi khóa lớp để xử lý cấp lại, đóng mã, rút học hoặc lưu thủ công đồng thời.
    const session = await tx.classSession.findUnique({
      where: { qrHash },
      select: {
        id: true, date: true, qrTeacherId: true, qrExpiresAt: true,
        courseClass: { select: { code: true, name: true, teacherId: true, teacher: { select: { locked: true } } } },
      },
    });
    if (!session || session.qrExpiresAt <= new Date() ||
        session.qrTeacherId !== session.courseClass.teacherId || session.courseClass.teacher.locked) throw expired();
    const { id: sessionId, courseClass: { code, name } } = session;
    const key = { sessionId, enrollmentId: enrollment.id };
    const existing = await tx.attendance.findUnique({ where: { sessionId_enrollmentId: key } });
    if (existing && existing.status !== 'PRESENT') {
      throw new HttpError(409, 'Giảng viên đã ghi nhận trạng thái khác. Hãy liên hệ giảng viên để điều chỉnh.', 'ATTENDANCE_MARKED');
    }
    if (confirm && !existing) {
      await tx.attendance.create({ data: { ...key, classId, status: 'PRESENT' } });
      await tx.classSession.update({ where: { id: sessionId }, data: { version: { increment: 1 } } });
    }
    return { classId, code, name, date: dateString(session.date), present: confirm || Boolean(existing) };
  });
}

module.exports = { issue, close, checkIn };
