const { HttpError } = require('../utils/http');
const { withTransaction } = require('./locking');
const { requireTeacher, requireEnrollment } = require('./permissions');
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
        publisherId: actor.id,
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
  });

  try {
    await ensureNotifications(outcome.publication.id);
  } catch {
    // Bản công bố đã commit; thông báo còn thiếu sẽ được bù khi đọc thông báo hoặc gửi lại.
  }

  return outcome;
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

module.exports = { publish, getResults };
