const { HttpError } = require('../utils/http');
const { requireTeacher, requireUser } = require('./permissions');
const { withTransaction } = require('./locking');
const { vietnamToday } = require('./timetable');

const day = date => date.toISOString().slice(0, 10);
const termKey = c => JSON.stringify([c.academicYear, c.semester]);

function courseInfo(c, studentCount) {
  const { id, code, name, academicYear, semester } = c;
  return { id, code, name, academicYear, semester, endsOn: day(c.endsOn), studentCount };
}

function examInfo(exam, course, today) {
  const date = day(exam.date);
  const status = date === today ? 'Hôm nay' : date > today ? 'Đang chờ' : 'Đã qua';
  return { ...course, ...exam, date, status };
}

function currentTerm(courses, today) {
  // Ưu tiên kỳ đang học, sau đó kỳ vừa kết thúc trong thời gian thi.
  const started = courses.filter(c => day(c.startsOn) <= today);
  const c = started.find(c => day(c.endsOn) >= today) ?? started[0] ?? courses.at(-1);
  return c ? { academicYear: c.academicYear, semester: c.semester } : null;
}

function list(actor) {
  return withTransaction(async tx => {
    const user = await requireUser(tx, actor, ['STUDENT', 'TEACHER']);
    const student = user.role === 'STUDENT';
    const membership = { studentId: user.id, withdrawnAt: null };
    const courses = await tx.courseClass.findMany({
      where: student ? { enrollments: { some: membership } } : { teacherId: user.id },
      orderBy: [{ startsOn: 'desc' }, { code: 'asc' }],
      select: {
        id: true, code: true, name: true, academicYear: true, semester: true, startsOn: true, endsOn: true,
        exams: true, _count: { select: { enrollments: { where: { withdrawnAt: null } } } },
        ...(student && {
          publishedVersion: true,
          enrollments: { where: membership, select: {
            paymentId: true,
            results: { select: { finalScore: true, passed: true, publication: { select: { version: true } } },
              orderBy: { publication: { version: 'desc' } }, take: 1 },
          } },
        }),
      },
    });
    const today = vietnamToday();
    const unpaid = new Set(student ? courses.filter(c => !c.enrollments[0].paymentId).map(termKey) : []);
    const items = [];
    const classes = courses.map(c => {
      const course = courseInfo(c, c._count.enrollments);
      const result = c.enrollments?.[0].results.find(r => r.publication.version === c.publishedVersion);
      for (const exam of c.exams) {
        const info = examInfo(exam, course, today);
        const visible = info.status === 'Đã qua' && result?.finalScore != null;
        items.push({
          ...info,
          ...(student && {
            score: visible ? Number(result.finalScore) : null,
            passed: visible ? result.passed : null,
            paid: !unpaid.has(termKey(c)),
          }),
        });
      }
      return course;
    });
    items.sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
    return { today, currentTerm: currentTerm(courses, today), classes, items };
  }, { isolationLevel: 'RepeatableRead' });
}

function create(actor, input) {
  return withTransaction(async tx => {
    const { classId, date, time } = input;
    // requireTeacher khóa lớp đến khi ghi xong đợt thi.
    const course = await requireTeacher(tx, actor, classId);
    if (date <= day(course.endsOn)) {
      throw new HttpError(400, 'Ngày thi phải sau ngày kết thúc lớp học phần.', 'VALIDATION');
    }
    const when = new Date(date);
    const existing = await tx.exam.findFirst({ where: { classId, date: when, time } });
    if (existing) throw new HttpError(409, 'Lớp đã có lịch thi vào giờ này.', 'DUPLICATE_EXAM');
    const last = await tx.exam.findFirst({ where: { classId }, orderBy: { round: 'desc' } });
    const exam = await tx.exam.create({ data: { ...input, date: when, round: (last?.round ?? 0) + 1 } });
    const count = await tx.enrollment.count({ where: { classId, withdrawnAt: null } });
    return examInfo(exam, courseInfo(course, count), vietnamToday());
  });
}

module.exports = { list, create };
