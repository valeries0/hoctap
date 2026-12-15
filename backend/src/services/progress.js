const { withTransaction } = require('./locking');
const { requireUser } = require('./permissions');
const { HttpError } = require('../utils/http');

function progress(actor, adviseeId) {
  return withTransaction(async tx => {
    const user = await requireUser(tx, actor, adviseeId ? 'TEACHER' : 'STUDENT');
    const today = new Date(new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date()));
    const student = await tx.user.findFirst({
      where: {
        role: 'STUDENT',
        ...(adviseeId ? { id: adviseeId, homeroom: { advisorId: user.id } } : { id: user.id }),
      },
      select: {
        code: true, fullName: true, email: true,
        homeroom: { select: { code: true, cohort: true } },
        major: { select: { name: true, totalCredits: true, faculty: { select: { name: true } } } },
        enrollments: {
          where: { withdrawnAt: null, courseClass: { endsOn: { lt: today } } },
          select: {
            courseClass: { select: {
              id: true, name: true, code: true, credits: true, academicYear: true, semester: true, publishedVersion: true,
            } },
            results: {
              select: { finalScore: true, passed: true, publication: { select: { version: true } } },
              orderBy: { publication: { version: 'desc' } }, take: 1,
            },
          },
          orderBy: [{ courseClass: { endsOn: 'asc' } }, { courseClass: { code: 'asc' } }],
        },
      },
    });
    if (!student) throw new HttpError(404, 'Không tìm thấy sinh viên trong lớp phụ trách.', 'NOT_FOUND');
    const courses = student.enrollments.map(({ courseClass, results }) => {
      const { publishedVersion, ...course } = courseClass;
      const result = results.find(r => r.publication.version === publishedVersion);
      return {
        ...course, finalScore: result?.finalScore == null ? null : Number(result.finalScore),
        passed: result?.passed ?? null,
      };
    });
    return {
      code: student.code, fullName: student.fullName, homeroom: student.homeroom?.code ?? null,
      faculty: student.major?.faculty.name ?? null, major: student.major?.name ?? null,
      totalCredits: student.major?.totalCredits ?? null,
      completedCredits: courses.reduce((sum, c) => sum + (c.passed ? c.credits : 0), 0),
      ...(adviseeId ? { email: student.email, cohort: student.homeroom.cohort } : { courses }),
    };
  }, { isolationLevel: 'RepeatableRead' });
}

async function recognition(actor, selection) {
  const student = await progress(actor);
  const courses = student.courses.filter(c => c.finalScore !== null && (selection.classId
    ? c.id === selection.classId
    : c.semester === selection.semester && c.academicYear === selection.academicYear));
  if (!courses.length) throw new HttpError(404, 'Chưa có kết quả đã công bố cho lựa chọn này.', 'NOT_FOUND');
  return { ...student, courses };
}

module.exports = { progress, recognition };
