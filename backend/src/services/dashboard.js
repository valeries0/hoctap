const learning = require('./learning');
const { HttpError } = require('../utils/http');
const { withTransaction } = require('./locking');
const { requireUser } = require('./permissions');
const { buildWeek, overlapSlot, slotDto, dateString } = require('./schedule');
const { calculate, summarize } = require('./gradeMath');
const {
  vietnamToday,
  mondayOf,
  parseTermFilter,
  collectTerms,
  filterByTerm,
} = require('./timetable');

const personSelect = { id: true, code: true, fullName: true };
const slotSelect = {
  select: { weekday: true, startMinute: true, endMinute: true },
  orderBy: [{ weekday: 'asc' }, { startMinute: 'asc' }],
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
  teacher: { select: personSelect },
  gradeVersion: true,
  publishedVersion: true,
  slots: slotSelect,
  _count: { select: { enrollments: { where: { withdrawnAt: null } } } },
};

function publicationState(record) {
  if (record.publishedVersion === null) return 'UNPUBLISHED';
  return record.publishedVersion === record.gradeVersion ? 'PUBLISHED' : 'CHANGED';
}

function findConflict(record, courses) {
  for (const course of courses) {
    if (course.id === record.id) continue;
    const slot = overlapSlot(record, course);
    if (slot) return { classId: course.id, code: course.code, ...slot };
  }
  return null;
}

function toClassDto(role, record, activeCourses) {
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
    enrolledCount: record._count.enrollments,
  };
  if (role === 'STUDENT') {
    result.enrolled = true;
    result.conflict = findConflict(record, activeCourses);
  } else {
    result.publicationState = publicationState(record);
  }
  return result;
}

function emptyAttendance() {
  return { present: 0, absent: 0, excused: 0 };
}

const { countUnreadNotices } = require('./feedback');

async function studentDashboard(tx, user, query) {
  const hasFilter = Object.values(query).some((value) => value !== undefined);
  if (hasFilter) {
    throw new HttpError(400, 'Trang chủ sinh viên không hỗ trợ bộ lọc.', 'VALIDATION');
  }

  const [records, unreadNotifications, missingNotifications] = await Promise.all([
    tx.courseClass.findMany({
      where: { enrollments: { some: { studentId: user.id, withdrawnAt: null } } },
      select: classSelect,
      orderBy: { code: 'asc' },
    }),
    tx.notification.count({
      where: {
        userId: user.id,
        readAt: null,
        result: {
          enrollment: {
            studentId: user.id,
            withdrawnAt: null,
          },
        },
      },
    }),
    tx.publicationResult.count({
      where: {
        enrollment: { studentId: user.id, withdrawnAt: null },
        notification: { is: null },
      },
    }),
  ]);

  const classIds = records.map((record) => record.id);
  const absentMap = new Map();
  if (classIds.length > 0) {
    const absentRows = await tx.attendance.groupBy({
      by: ['classId'],
      where: {
        classId: { in: classIds },
        status: 'ABSENT',
        enrollment: { studentId: user.id, withdrawnAt: null },
      },
      _count: { _all: true },
    });
    for (const row of absentRows) {
      absentMap.set(row.classId, row._count._all);
    }
  }

  const todayDate = vietnamToday();
  const today = buildWeek(records, mondayOf(todayDate))
    .filter((item) => item.date === todayDate)
    .map(({ classId, code, name, date, start, end }) => ({
      classId,
      code,
      name,
      date,
      start,
      end,
    }));

  const classes = records.map((record) => toClassDto('STUDENT', record, records));
  const attendance = records.map((record) => ({
    classId: record.id,
    absent: absentMap.get(record.id) ?? 0,
  }));

  return {
    classes,
    today,
    attendance,
    unreadCount: unreadNotifications + missingNotifications + await countUnreadNotices(tx, user) + await learning.countUnreadNotices(tx, user),
  };
}

async function teacherDashboard(tx, user, query) {
  const filter = parseTermFilter(query);
  const records = await tx.courseClass.findMany({
    where: { teacherId: user.id },
    select: classSelect,
    orderBy: { code: 'asc' },
  });

  const terms = collectTerms(records);
  const filtered = filterByTerm(records, filter);
  if (filtered.length === 0) {
    return {
      terms,
      stats: {
        ...summarize([]),
        attendance: emptyAttendance(),
      },
      classes: [],
    };
  }

  const classIds = filtered.map((record) => record.id);
  const [components, enrollments, attendanceRows] = await Promise.all([
    tx.gradeComponent.findMany({
      where: { classId: { in: classIds } },
      select: { id: true, classId: true, name: true, weight: true, position: true },
      orderBy: [{ classId: 'asc' }, { position: 'asc' }],
    }),
    tx.enrollment.findMany({
      where: { classId: { in: classIds }, withdrawnAt: null },
      select: {
        id: true,
        classId: true,
        scores: { select: { componentId: true, value: true } },
      },
    }),
    tx.attendance.groupBy({
      by: ['classId', 'status'],
      where: {
        classId: { in: classIds },
        enrollment: { withdrawnAt: null },
      },
      _count: { _all: true },
    }),
  ]);

  const componentsByClass = new Map();
  for (const component of components) {
    let list = componentsByClass.get(component.classId);
    if (!list) {
      list = [];
      componentsByClass.set(component.classId, list);
    }
    list.push(component);
  }

  const enrollmentsByClass = new Map();
  for (const enrollment of enrollments) {
    let list = enrollmentsByClass.get(enrollment.classId);
    if (!list) {
      list = [];
      enrollmentsByClass.set(enrollment.classId, list);
    }
    list.push(enrollment);
  }

  const attendanceByClass = new Map();
  for (const row of attendanceRows) {
    let counts = attendanceByClass.get(row.classId);
    if (!counts) {
      counts = emptyAttendance();
      attendanceByClass.set(row.classId, counts);
    }
    if (row.status === 'PRESENT') counts.present = row._count._all;
    else if (row.status === 'ABSENT') counts.absent = row._count._all;
    else if (row.status === 'EXCUSED') counts.excused = row._count._all;
  }

  const allRows = [];
  const totalAttendance = emptyAttendance();
  const classes = filtered.map((record) => {
    const classComponents = componentsByClass.get(record.id) ?? [];
    const classEnrollments = enrollmentsByClass.get(record.id) ?? [];
    const classRows = classEnrollments.map((enrollment) => {
      const result = calculate(classComponents, enrollment.scores);
      allRows.push(result);
      return result;
    });
    const classAttendance = attendanceByClass.get(record.id) ?? emptyAttendance();
    totalAttendance.present += classAttendance.present;
    totalAttendance.absent += classAttendance.absent;
    totalAttendance.excused += classAttendance.excused;
    return {
      class: toClassDto('TEACHER', record, null),
      stats: {
        ...summarize(classRows),
        attendance: classAttendance,
      },
    };
  });

  return {
    terms,
    stats: {
      ...summarize(allRows),
      attendance: totalAttendance,
    },
    classes,
  };
}

async function adminDashboard(tx, query) {
  const filter = parseTermFilter(query);
  const [userGroups, records] = await Promise.all([
    tx.user.groupBy({
      by: ['role'],
      _count: { _all: true },
    }),
    tx.courseClass.findMany({
      select: classSelect,
      orderBy: { code: 'asc' },
    }),
  ]);

  const usersByRole = { STUDENT: 0, TEACHER: 0, ADMIN: 0 };
  for (const row of userGroups) {
    if (row.role in usersByRole) {
      usersByRole[row.role] = row._count._all;
    }
  }
  const userCount = usersByRole.STUDENT + usersByRole.TEACHER + usersByRole.ADMIN;

  const terms = collectTerms(records);
  const filtered = filterByTerm(records, filter);
  const publicationCounts = { UNPUBLISHED: 0, PUBLISHED: 0, CHANGED: 0 };
  let openCount = 0;
  const classes = filtered.map((record) => {
    const dto = toClassDto('ADMIN', record, null);
    if (dto.isOpen) openCount += 1;
    publicationCounts[dto.publicationState] += 1;
    return dto;
  });

  return {
    terms,
    userCount,
    usersByRole,
    classCount: classes.length,
    openCount,
    publishedCount: publicationCounts.PUBLISHED + publicationCounts.CHANGED,
    publicationCounts,
    classes,
  };
}

function getDashboard(actor, query = {}) {
  return withTransaction(async (tx) => {
    await tx.$executeRaw`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ`;
    const user = await requireUser(tx, actor);
    if (user.role === 'STUDENT') return studentDashboard(tx, user, query);
    if (user.role === 'TEACHER') return teacherDashboard(tx, user, query);
    return adminDashboard(tx, query);
  });
}

module.exports = { getDashboard };
