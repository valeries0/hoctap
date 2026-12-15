const { invalidateTerm } = require('./finance');
const { HttpError } = require('../utils/http');
const { withTransaction, lockClass } = require('./locking');
const { requireUser } = require('./permissions');
const { classDto } = require('./classes');

async function lockRegistration(tx, actor, id) {
  // requireUser khóa sinh viên trước khi khóa lớp để tuần tự hóa cả các đăng ký khác lớp.
  const student = await requireUser(tx, actor, 'STUDENT');
  const record = await lockClass(tx, id);
  if (!record) throw new HttpError(404, 'Không tìm thấy lớp học phần.', 'NOT_FOUND');
  const course = await classDto(tx, student, record);
  if (!course.isOpen) {
    throw new HttpError(409, 'Lớp học phần đã đóng đăng ký.', 'CLASS_CLOSED');
  }
  return { student, course };
}

async function membershipResult(tx, student, course, enrollment) {
  await invalidateTerm(tx, student.id, course);
  await tx.courseClass.update({
    where: { id: course.id },
    data: { gradeVersion: { increment: 1 } },
    select: { id: true },
  });
  return {
    enrollmentId: enrollment.id,
    class: await classDto(tx, student, course),
  };
}

function enroll(actor, id) {
  return withTransaction(async (tx) => {
    const { student, course } = await lockRegistration(tx, actor, id);
    if (course.enrolled) {
      throw new HttpError(409, 'Bạn đã đăng ký lớp học phần này.', 'ALREADY_ENROLLED');
    }
    if (course.enrolledCount >= course.capacity) {
      throw new HttpError(409, `Lớp đã đủ sĩ số (${course.enrolledCount}/${course.capacity}).`, 'CLASS_FULL');
    }
    if (course.conflict) {
      const { code, weekday, start, end } = course.conflict;
      const day = weekday === 7 ? 'Chủ nhật' : `Thứ ${weekday + 1}`;
      throw new HttpError(409, `Trùng lịch với lớp ${code} vào ${day} từ ${start} đến ${end}.`, 'SCHEDULE_CONFLICT');
    }

    const key = { classId: course.id, studentId: student.id };
    const joinedAt = new Date();
    const enrollment = await tx.enrollment.upsert({
      where: { classId_studentId: key },
      create: { ...key, joinedAt },
      update: { joinedAt, withdrawnAt: null },
      select: { id: true },
    });
    return membershipResult(tx, student, course, enrollment);
  });
}

function withdraw(actor, id) {
  return withTransaction(async (tx) => {
    const { student, course } = await lockRegistration(tx, actor, id);
    if (!course.enrolled) {
      throw new HttpError(409, 'Bạn hiện không đăng ký lớp học phần này.', 'NOT_ENROLLED');
    }
    const enrollment = await tx.enrollment.update({
      where: { classId_studentId: { classId: course.id, studentId: student.id } },
      data: { withdrawnAt: new Date() },
      select: { id: true },
    });
    return membershipResult(tx, student, course, enrollment);
  });
}

module.exports = { enroll, withdraw };
