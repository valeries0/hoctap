const { search } = require('./search');
const { HttpError } = require('../utils/http');
const { withTransaction } = require('./locking');
const { requireUser, requireTeacher, requireEnrollment } = require('./permissions');
const { validateSchedule, overlapSlot, slotDto, dateString } = require('./schedule');

const personSelect = { id: true, code: true, fullName: true };
const slotSelect = {
  select: { weekday: true, startMinute: true, endMinute: true },
  orderBy: [{ weekday: 'asc' }, { startMinute: 'asc' }],
};
const scheduleSelect = {
  id: true,
  code: true,
  startsOn: true,
  endsOn: true,
  slots: slotSelect,
};
const classSelect = {
  ...scheduleSelect,
  name: true,
  semester: true,
  academicYear: true,
  credits: true,
  capacity: true,
  isOpen: true,
  teacherId: true,
  teacher: { select: personSelect },
  department: { include: { faculty: true } },
  gradeVersion: true,
  publishedVersion: true,
  _count: { select: { enrollments: { where: { withdrawnAt: null } } } },
};

function invalid(message) {
  throw new HttpError(400, message, 'VALIDATION');
}

function normalizeSemester(value) {
  return value.trim().normalize('NFC');
}

function fold(value) {
  return value.trim().normalize('NFC').toLocaleLowerCase('vi');
}

function booleanFilter(value) {
  if (value === undefined) return undefined;
  if (value === true || value === 'true') return true;
  if (value === false || value === 'false') return false;
  invalid('Giá trị bộ lọc phải là true hoặc false.');
}

function publicationState(record) {
  if (record.publishedVersion === null) return 'UNPUBLISHED';
  return record.publishedVersion === record.gradeVersion ? 'PUBLISHED' : 'CHANGED';
}

function activeSchedules(tx, studentId) {
  return tx.courseClass.findMany({
    where: { enrollments: { some: { studentId, withdrawnAt: null } } },
    select: scheduleSelect,
    orderBy: { code: 'asc' },
  });
}

function studentContext(courses) {
  return { courses, ids: new Set(courses.map((course) => course.id)) };
}

function findConflict(record, courses) {
  for (const course of courses) {
    if (course.id === record.id) continue;
    const slot = overlapSlot(record, course);
    if (slot) return { classId: course.id, code: course.code, ...slot };
  }
  return null;
}

function toClass(actor, record, context) {
  if (actor.role === 'TEACHER' && record.teacherId !== actor.id) {
    throw new HttpError(403, 'Bạn không phụ trách lớp học phần này.', 'FORBIDDEN');
  }
  const result = {
    id: record.id,
    code: record.code,
    name: record.name,
    semester: record.semester,
    academicYear: record.academicYear,
    startsOn: dateString(record.startsOn),
    endsOn: dateString(record.endsOn),
    credits: record.credits,
    capacity: record.capacity,
    slots: record.slots.map(slotDto),
    isOpen: record.isOpen,
    teacher: record.teacher,
    ...(record.department && { department: record.department }),
    enrolledCount: record._count.enrollments,
  };
  if (actor.role === 'STUDENT') {
    result.enrolled = context.ids.has(record.id);
    result.conflict = findConflict(record, context.courses);
  } else {
    result.publicationState = publicationState(record);
  }
  return result;
}

// Đọc lại trong transaction của bên gọi để phản ánh cả đăng ký hoặc rút vừa ghi.
async function classDto(tx, actor, record) {
  const course = await tx.courseClass.findUnique({
    where: { id: record.id },
    select: classSelect,
  });
  if (!course) throw new HttpError(404, 'Không tìm thấy lớp học phần.', 'NOT_FOUND');
  const context = actor.role === 'STUDENT'
    ? studentContext(await activeSchedules(tx, actor.id))
    : null;
  return toClass(actor, course, context);
}

function listClasses(actor, query = {}) {
  return withTransaction(async (tx) => {
    // Đặt mức cô lập trước truy vấn đầu tiên để danh mục, sĩ số và lịch cùng một ảnh dữ liệu.
    await tx.$executeRaw`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ`;
    const user = await requireUser(tx, actor);
    if (query.mine !== undefined && user.role !== 'STUDENT') {
      invalid('Bộ lọc lớp đang học chỉ dành cho sinh viên.');
    }
    const mine = booleanFilter(query.mine);
    const isOpen = booleanFilter(query.isOpen);
    const q = fold(query.q ?? '');
    const semester = fold(query.semester ?? '');
    const academicYear = query.academicYear?.trim();
    const where = {};
    if (user.role === 'TEACHER') where.teacherId = user.id;
    if (mine) where.enrollments = { some: { studentId: user.id, withdrawnAt: null } };
    const records = await tx.courseClass.findMany({
      where,
      select: classSelect,
      orderBy: { code: 'asc' },
    });
    const context = user.role === 'STUDENT'
      ? studentContext(mine ? records : await activeSchedules(tx, user.id))
      : null;
    const terms = new Map();
    const items = [];
    for (const record of records) {
      const term = { academicYear: record.academicYear, semester: record.semester };
      const key = `${term.academicYear}/${fold(term.semester)}`;
      if (!terms.has(key)) terms.set(key, term);
      if (semester && fold(record.semester) !== semester) continue;
      if (academicYear && record.academicYear !== academicYear) continue;
      if (isOpen !== undefined && record.isOpen !== isOpen) continue;
      items.push(toClass(user, record, context));
    }
    return { items: search(items, q, row => [row.code, row.name]), terms: [...terms.values()] };
  });
}

async function createClass(actor, input) {
  try {
    return await withTransaction(async (tx) => {
      const teacher = await requireUser(tx, actor, 'TEACHER');
      const code = input.code.trim().toUpperCase();
      const name = input.name.trim();
      const semester = normalizeSemester(input.semester);
      const academicYear = input.academicYear.trim();
      if (!/^[A-Za-z0-9._-]{1,32}$/.test(input.code.trim())) {
        invalid('Mã lớp phải có từ 1 đến 32 ký tự chữ, số, dấu chấm, gạch dưới hoặc gạch ngang.');
      }
      if (!name || name.length > 150) invalid('Tên học phần phải có từ 1 đến 150 ký tự.');
      if (!semester || semester.length > 30) invalid('Học kỳ phải có từ 1 đến 30 ký tự.');
      const years = /^(\d{4})-(\d{4})$/.exec(academicYear);
      if (!years || Number(years[2]) !== Number(years[1]) + 1) {
        invalid('Năm học phải gồm hai năm liên tiếp, ví dụ 2025-2026.');
      }
      if (!Number.isInteger(input.credits) || input.credits < 1 || input.credits > 10000) {
        invalid('Số tín chỉ phải là số nguyên từ 1 đến 10000.');
      }
      if (!Number.isInteger(input.capacity) || input.capacity < 1 || input.capacity > 10000) {
        invalid('Sĩ số tối đa phải là số nguyên từ 1 đến 10000.');
      }
      const { startsOn, endsOn, slots } = validateSchedule(input);
      if (input.departmentId && !await tx.department.findUnique({ where: { id: input.departmentId } })) {
        invalid('Bộ môn không tồn tại.');
      }
      const course = await tx.courseClass.create({
        data: {
          code,
          name,
          semester,
          academicYear,
          startsOn,
          endsOn,
          credits: input.credits,
          capacity: input.capacity,
          teacherId: teacher.id,
          departmentId: input.departmentId,
          isOpen: false,
          slots: { create: slots },
        },
        select: classSelect,
      });
      return toClass(teacher, course, null);
    });
  } catch (error) {
    const target = error.meta?.target;
    if (error.code === 'P2002' && (!error.meta?.modelName || error.meta.modelName === 'CourseClass') &&
        ((Array.isArray(target) && target.length === 1 && target[0] === 'code') ||
          target === 'CourseClass_code_key')) {
      throw new HttpError(409, 'Mã lớp học phần đã được sử dụng.', 'CLASS_CODE_TAKEN');
    }
    throw error;
  }
}

function getClass(actor, id) {
  return withTransaction(async (tx) => {
    await tx.$executeRaw`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ`;
    if (actor.role === 'TEACHER') {
      await requireTeacher(tx, actor, id);
    } else if (actor.role === 'STUDENT') {
      await requireEnrollment(tx, actor, id);
    } else {
      await requireUser(tx, actor, 'ADMIN');
    }
    return classDto(tx, actor, { id });
  });
}

function setRegistration(actor, id, isOpen) {
  return withTransaction(async (tx) => {
    const course = await requireTeacher(tx, actor, id);
    if (typeof isOpen !== 'boolean') invalid('Trạng thái đăng ký phải là true hoặc false.');
    if (course.isOpen !== isOpen) {
      await tx.courseClass.update({ where: { id }, data: { isOpen }, select: { id: true } });
    }
    return classDto(tx, actor, course);
  });
}

function listStudents(actor, id) {
  return withTransaction(async (tx) => {
    await tx.$executeRaw`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ`;
    await requireTeacher(tx, actor, id);
    const rows = await tx.enrollment.findMany({
      where: { classId: id },
      select: {
        id: true,
        student: { select: personSelect },
        joinedAt: true,
        withdrawnAt: true,
      },
      orderBy: { student: { code: 'asc' } },
    });
    const active = [];
    const withdrawn = [];
    for (const row of rows) {
      const group = row.withdrawnAt === null ? active : withdrawn;
      group.push({
        enrollmentId: row.id,
        student: row.student,
        joinedAt: row.joinedAt,
        withdrawnAt: row.withdrawnAt,
      });
    }
    return { items: [...active, ...withdrawn], enrolledCount: active.length };
  });
}

module.exports = { listClasses, createClass, getClass, setRegistration, listStudents, classDto };
