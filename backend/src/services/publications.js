const { HttpError } = require('../utils/http');
const prisma = require('../utils/prisma');
const { withTransaction, lockUser } = require('./locking');
const { requireTeacher, requireEnrollment, requireClass } = require('./permissions');
const { calculate, decimalToNumber } = require('./gradeMath');
const { ensureNotifications } = require('./notifications');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BATCH_CHUNK_SIZE = 500;

function invalid(message) {
  throw new HttpError(400, message, 'VALIDATION');
}

function validateUuid(value, label) {
  if (typeof value !== 'string' || !UUID_RE.test(value.trim())) {
    invalid(`${label} phải là UUID hợp lệ.`);
  }
  return value.trim().toLowerCase();
}

function validateVersion(input) {
  if (!input || typeof input !== 'object') {
    invalid('Dữ liệu công bố bảng điểm không hợp lệ.');
  }
  const { version } = input;
  if (!Number.isInteger(version) || version < 0) {
    invalid('Phiên bản bảng điểm phải là số nguyên không âm.');
  }
  return version;
}

async function publish(actor, id, input) {
  const classId = validateUuid(id, 'Mã lớp học phần');
  const version = validateVersion(input);

  const outcome = await withTransaction(async (tx) => {
    const course = await requireTeacher(tx, actor, classId);

    return release(tx, course, actor.id, version);
  });
  return notify(outcome);
}

async function release(tx, course, publisherId, version) {
  if (course.gradeVersion !== version) {
    throw new HttpError(
      409,
      'Bảng điểm đã thay đổi. Vui lòng tải lại trước khi công bố.',
      'STALE_VERSION'
    );
  }

  if (course.publishedVersion === version) {
    const existing = await tx.publication.findUnique({
      where: { classId_version: { classId: course.id, version } },
      select: {
        id: true,
        version: true,
        createdAt: true,
        _count: { select: { results: true } },
      },
    });
    if (existing) {
      if (course.scheduledAt) {
        await tx.courseClass.update({
          where: { id: course.id },
          data: { scheduledAt: null },
          select: { id: true },
        });
      }
      return {
        created: false,
        publication: {
          id: existing.id,
          version: existing.version,
          publishedAt: course.publishedAt ?? existing.createdAt,
          recipientCount: existing._count.results,
        },
      };
    }
  }

  const [components, activeEnrollments] = await Promise.all([
    tx.gradeComponent.findMany({
      where: { classId: course.id },
      select: { id: true, name: true, weight: true, position: true },
      orderBy: { position: 'asc' },
    }),
    tx.enrollment.findMany({
      where: { classId: course.id, withdrawnAt: null },
      select: {
        id: true,
        scores: { select: { componentId: true, value: true } },
      },
      orderBy: { student: { code: 'asc' } },
    }),
  ]);

  if (components.length === 0) {
    throw new HttpError(
      409,
      'Chưa có cấu hình thành phần điểm để công bố.',
      'NO_COMPONENTS'
    );
  }

  if (activeEnrollments.length === 0) {
    throw new HttpError(
      409,
      'Lớp học phần chưa có sinh viên đang học để công bố kết quả.',
      'EMPTY_CLASS'
    );
  }

  const componentDtos = components.map((component) => ({
    id: component.id,
    name: component.name,
    weight: decimalToNumber(component.weight),
    position: component.position,
  }));

  const publishedAt = new Date();
  const publication = await tx.publication.create({
    data: {
      classId: course.id,
      version,
      publisherId,
      createdAt: publishedAt,
    },
    select: { id: true, version: true, createdAt: true },
  });

  const resultRows = activeEnrollments.map((enrollment) => {
    const scoreMap = new Map(enrollment.scores.map((score) => [score.componentId, score.value]));
    const calc = calculate(componentDtos, scoreMap);
    return {
      classId: course.id,
      publicationId: publication.id,
      enrollmentId: enrollment.id,
      details: calc.details,
      finalScore: calc.finalScore === null ? null : calc.finalScore.toFixed(1),
      passed: calc.passed,
      createdAt: publishedAt,
    };
  });

  for (let offset = 0; offset < resultRows.length; offset += BATCH_CHUNK_SIZE) {
    await tx.publicationResult.createMany({
      data: resultRows.slice(offset, offset + BATCH_CHUNK_SIZE),
    });
  }

  await tx.courseClass.update({
    where: { id: course.id },
    data: {
      publishedVersion: version,
      scheduledAt: null,
      publishedAt,
    },
    select: { id: true },
  });

  return {
    created: true,
    publication: {
      id: publication.id,
      version: publication.version,
      publishedAt,
      recipientCount: resultRows.length,
    },
  };
}

async function notify(outcome) {
  if (!outcome) return null;


  try {
    await ensureNotifications(outcome.publication.id);
  } catch {
    // Bản công bố đã commit; thông báo còn thiếu sẽ được bù khi đọc thông báo hoặc gửi lại.
  }

  return outcome;
}

async function schedule(actor, id, input) {
  const classId = validateUuid(id, 'Mã lớp học phần');
  const version = validateVersion(input);
  const rawScheduledAt = input.scheduledAt;
  let date = null;
  if (rawScheduledAt !== null && rawScheduledAt !== undefined) {
    if (typeof rawScheduledAt !== 'string' && !(rawScheduledAt instanceof Date)) {
      invalid('Thời điểm công bố không hợp lệ.');
    }
    date = rawScheduledAt instanceof Date ? rawScheduledAt : new Date(rawScheduledAt);
    if (Number.isNaN(date.getTime())) {
      invalid('Thời điểm công bố không hợp lệ.');
    }
  }

  return withTransaction(async (tx) => {
    const course = await requireTeacher(tx, actor, classId);
    const now = new Date();
    if (
      course.gradeVersion !== version ||
      course.publishedVersion === version ||
      (course.scheduledAt && course.scheduledAt <= now)
    ) {
      throw new HttpError(409, 'Bảng điểm đã thay đổi hoặc đến giờ công bố. Hãy tải lại.', 'STALE_VERSION');
    }
    if (date) {
      if (!(date > now)) invalid('Hãy chọn thời điểm trong tương lai.');
      if (!(await tx.gradeComponent.count({ where: { classId } }))) {
        throw new HttpError(409, 'Chưa cấu hình điểm.', 'NO_COMPONENTS');
      }
      if (!(await tx.enrollment.count({ where: { classId, withdrawnAt: null } }))) {
        throw new HttpError(409, 'Lớp chưa có sinh viên.', 'EMPTY_CLASS');
      }
    }
    return tx.courseClass.update({
      where: { id: classId },
      data: { scheduledAt: date },
      select: { scheduledAt: true },
    });
  });
}

// Không lưu token của giảng viên. Khóa theo cùng thứ tự với công bố thủ công,
// kiểm tra lại lịch bên trong giao dịch để nhiều máy chủ không công bố trùng.
async function runDue() {
  const due = await prisma.courseClass.findMany({
    where: { scheduledAt: { lte: new Date() } },
    orderBy: { scheduledAt: 'asc' },
    select: { id: true, teacherId: true, gradeVersion: true, scheduledAt: true },
  });
  for (const job of due) {
    try {
      const outcome = await withTransaction(async (tx) => {
        await lockUser(tx, job.teacherId);
        const teacher = await tx.user.findFirst({
          where: { id: job.teacherId, role: 'TEACHER', locked: false },
          select: { id: true },
        });
        const course = await requireClass(tx, job.id);
        if (
          course.teacherId !== job.teacherId ||
          course.gradeVersion !== job.gradeVersion ||
          course.scheduledAt?.getTime() !== job.scheduledAt.getTime()
        ) {
          return null;
        }
        if (!teacher) {
          await tx.courseClass.update({
            where: { id: course.id },
            data: { scheduledAt: null },
            select: { id: true },
          });
          return null;
        }
        return release(tx, course, teacher.id, job.gradeVersion);
      });
      await notify(outcome);
    } catch (error) {
      if (error?.code === 'EMPTY_CLASS' || error?.code === 'NO_COMPONENTS') {
        try {
          await prisma.courseClass.updateMany({
            where: {
              id: job.id,
              gradeVersion: job.gradeVersion,
              scheduledAt: job.scheduledAt,
            },
            data: { scheduledAt: null },
          });
        } catch (cleanupError) {
          console.error('Không thể xóa lịch công bố lỗi', job.id, cleanupError?.code ?? cleanupError?.message);
        }
      }
      console.error('Không thể công bố theo lịch', job.id, error?.code ?? error?.message);
    }
  }
}

function getResults(actor, id) {
  const classId = validateUuid(id, 'Mã lớp học phần');
  return withTransaction(async (tx) => {
    await tx.$executeRaw`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ`;
    const enrollment = await requireEnrollment(tx, actor, classId);
    const latest = await tx.publicationResult.findFirst({
      where: {
        enrollmentId: enrollment.id,
        classId: enrollment.classId,
      },
      select: {
        details: true,
        finalScore: true,
        passed: true,
        publication: {
          select: {
            version: true,
            createdAt: true,
          },
        },
      },
      orderBy: [
        { publication: { version: 'desc' } },
        { createdAt: 'desc' },
      ],
    });

    if (!latest) {
      return { publication: null };
    }

    const details = Array.isArray(latest.details)
      ? latest.details.map((item) => ({
          componentId: item.componentId,
          name: item.name,
          weight: item.weight,
          value: item.value ?? null,
        }))
      : [];

    return {
      publication: {
        version: latest.publication.version,
        publishedAt: latest.publication.createdAt,
        details,
        finalScore: decimalToNumber(latest.finalScore),
        passed: latest.passed,
      },
    };
  });
}

module.exports = { publish, getResults, schedule, runDue };
