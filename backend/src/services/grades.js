const { randomUUID } = require('node:crypto');
const { Prisma } = require('@prisma/client');
const { HttpError } = require('../utils/http');
const { withTransaction } = require('./locking');
const { requireTeacher } = require('./permissions');
const { calculate, toScaledInt, formatScaled, decimalToNumber } = require('./gradeMath');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOTAL_WEIGHT_SCALED = 10000;
const MAX_COMPONENTS = 50;
const MAX_SCORE_ENTRIES = 10000;
const BATCH_CHUNK_SIZE = 500;

const personSelect = { id: true, code: true, fullName: true };
const courseGradeSelect = {
  id: true,
  gradeVersion: true,
  publishedVersion: true,
  publishedAt: true,
  scheduledAt: true,
};

function invalid(message) {
  throw new HttpError(400, message, 'VALIDATION');
}

function foldName(value) {
  return value.trim().normalize('NFC').toLocaleLowerCase('vi');
}

function publicationState(record) {
  if (record.publishedVersion === null) return 'UNPUBLISHED';
  return record.publishedVersion === record.gradeVersion ? 'PUBLISHED' : 'CHANGED';
}

function validateVersion(version) {
  if (!Number.isInteger(version) || version < 0) {
    invalid('Phiên bản bảng điểm phải là số nguyên không âm.');
  }
}

function validateUuid(value, label) {
  if (typeof value !== 'string' || !UUID_RE.test(value.trim())) {
    invalid(`${label} phải là UUID hợp lệ.`);
  }
  return value.trim().toLowerCase();
}

function parseStrictNumberScaled(value, label) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    invalid(`${label} phải là số hữu hạn.`);
  }
  const scaled = toScaledInt(value, 2);
  if (scaled === null) {
    invalid(`${label} chỉ được có tối đa hai chữ số thập phân.`);
  }
  return scaled;
}

async function buildGradebook(tx, course) {
  const [components, enrollments] = await Promise.all([
    tx.gradeComponent.findMany({
      where: { classId: course.id },
      select: { id: true, name: true, weight: true, position: true },
      orderBy: { position: 'asc' },
    }),
    tx.enrollment.findMany({
      where: { classId: course.id, withdrawnAt: null },
      select: {
        id: true,
        student: { select: personSelect },
        scores: { select: { componentId: true, value: true } },
      },
      orderBy: { student: { code: 'asc' } },
    }),
  ]);

  const componentDtos = components.map((component) => ({
    id: component.id,
    name: component.name,
    weight: decimalToNumber(component.weight),
    position: component.position,
  }));

  const rows = enrollments.map((enrollment) => {
    const scoreMap = new Map(enrollment.scores.map((score) => [score.componentId, score.value]));
    const result = calculate(componentDtos, scoreMap);
    return {
      enrollmentId: enrollment.id,
      student: enrollment.student,
      ...result,
    };
  });

  return {
    version: course.gradeVersion,
    publicationState: publicationState(course),
    publishedAt: course.publishedAt,
    scheduledAt: course.scheduledAt,
    components: componentDtos,
    rows,
  };
}

async function readGradebook(tx, actor, classId) {
  const course = await requireTeacher(tx, actor, classId);
  return buildGradebook(tx, course);
}

function getGrades(actor, id) {
  return withTransaction(async (tx) => {
    await tx.$executeRaw`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ`;
    return readGradebook(tx, actor, id);
  });
}

function parseComponentsInput(input) {
  if (!input || typeof input !== 'object') invalid('Dữ liệu cấu hình bảng điểm không hợp lệ.');
  validateVersion(input.version);
  if (!Array.isArray(input.components) || input.components.length < 1 || input.components.length > MAX_COMPONENTS) {
    invalid('Cấu hình bảng điểm phải có từ 1 đến 50 thành phần.');
  }

  const seenNames = new Set();
  const seenIds = new Set();
  let totalWeightScaled = 0;
  const normalized = [];

  for (let index = 0; index < input.components.length; index += 1) {
    const item = input.components[index];
    if (!item || typeof item !== 'object') invalid('Thành phần điểm không hợp lệ.');

    let componentId;
    if (item.id !== undefined) {
      componentId = validateUuid(item.id, 'Mã thành phần điểm');
      if (seenIds.has(componentId)) {
        invalid('Danh sách thành phần điểm chứa mã bị trùng.');
      }
      seenIds.add(componentId);
    }

    if (typeof item.name !== 'string') invalid('Tên thành phần điểm phải là chuỗi.');
    const name = item.name.trim();
    if (name.length < 1 || name.length > 80) {
      invalid('Tên thành phần điểm phải có từ 1 đến 80 ký tự.');
    }
    const folded = foldName(name);
    if (seenNames.has(folded)) {
      invalid('Tên các thành phần điểm không được trùng nhau.');
    }
    seenNames.add(folded);

    const weightScaled = parseStrictNumberScaled(item.weight, 'Trọng số');
    if (weightScaled <= 0 || weightScaled > TOTAL_WEIGHT_SCALED) {
      invalid('Trọng số phải lớn hơn 0 và không vượt quá 100.');
    }
    totalWeightScaled += weightScaled;

    normalized.push({
      id: componentId,
      name,
      weightScaled,
      position: index,
    });
  }

  if (totalWeightScaled !== TOTAL_WEIGHT_SCALED) {
    throw new HttpError(400, 'Tổng trọng số các thành phần điểm phải đúng bằng 100%.', 'WEIGHT_TOTAL');
  }

  return { version: input.version, components: normalized };
}

function setComponents(actor, id, input) {
  return withTransaction(async (tx) => {
    const course = await requireTeacher(tx, actor, id);
    const parsed = parseComponentsInput(input);

    if (course.gradeVersion !== parsed.version) {
      throw new HttpError(
        409,
        'Bảng điểm đã được cập nhật bởi thao tác khác. Vui lòng tải lại trước khi lưu.',
        'STALE_VERSION'
      );
    }

    const existing = await tx.gradeComponent.findMany({
      where: { classId: course.id },
      select: { id: true, name: true, weight: true, position: true },
      orderBy: { position: 'asc' },
    });
    const existingById = new Map(
      existing.map((component) => [component.id.toLowerCase(), component])
    );

    const incomingIds = new Set();
    for (const component of parsed.components) {
      if (component.id !== undefined) {
        if (!existingById.has(component.id)) {
          invalid('Thành phần điểm không thuộc lớp học phần này.');
        }
        incomingIds.add(component.id);
      }
    }

    const removedIds = existing
      .filter((component) => !incomingIds.has(component.id.toLowerCase()))
      .map((component) => component.id.toLowerCase());

    if (removedIds.length > 0) {
      const usedScore = await tx.score.findFirst({
        where: { classId: course.id, componentId: { in: removedIds } },
        select: { id: true },
      });
      if (usedScore) {
        throw new HttpError(
          409,
          'Không thể xóa thành phần điểm đã có dữ liệu điểm của sinh viên.',
          'COMPONENT_IN_USE'
        );
      }
    }

    let changed = removedIds.length > 0 || existing.length !== parsed.components.length;
    if (!changed) {
      for (const component of parsed.components) {
        if (component.id === undefined) {
          changed = true;
          break;
        }
        const current = existingById.get(component.id);
        if (
          current.name !== component.name ||
          toScaledInt(current.weight, 2) !== component.weightScaled ||
          current.position !== component.position
        ) {
          changed = true;
          break;
        }
      }
    }

    if (!changed) {
      return buildGradebook(tx, course);
    }

    if (removedIds.length > 0) {
      await tx.gradeComponent.deleteMany({
        where: { classId: course.id, id: { in: removedIds } },
      });
    }

    for (const component of parsed.components) {
      if (component.id !== undefined) {
        const current = existingById.get(component.id);
        if (
          current.name !== component.name ||
          toScaledInt(current.weight, 2) !== component.weightScaled ||
          current.position !== component.position
        ) {
          await tx.gradeComponent.update({
            where: { id_classId: { id: component.id, classId: course.id } },
            data: {
              name: component.name,
              weight: formatScaled(component.weightScaled),
              position: component.position,
            },
            select: { id: true },
          });
        }
      } else {
        await tx.gradeComponent.create({
          data: {
            classId: course.id,
            name: component.name,
            weight: formatScaled(component.weightScaled),
            position: component.position,
          },
          select: { id: true },
        });
      }
    }

    const updatedCourse = await tx.courseClass.update({
      where: { id: course.id },
      data: { gradeVersion: { increment: 1 } },
      select: courseGradeSelect,
    });
    return buildGradebook(tx, updatedCourse);
  });
}

function parseScoresInput(input) {
  if (!input || typeof input !== 'object') invalid('Dữ liệu nhập điểm không hợp lệ.');
  validateVersion(input.version);
  if (!Array.isArray(input.entries) || input.entries.length < 1 || input.entries.length > MAX_SCORE_ENTRIES) {
    invalid('Danh sách điểm phải có từ 1 đến 10000 bản ghi.');
  }

  const seenPairs = new Set();
  const normalized = [];

  for (const entry of input.entries) {
    if (!entry || typeof entry !== 'object') invalid('Bản ghi điểm không hợp lệ.');
    const enrollmentId = validateUuid(entry.enrollmentId, 'Mã đăng ký');
    const componentId = validateUuid(entry.componentId, 'Mã thành phần điểm');
    const key = `${enrollmentId}:${componentId}`;
    if (seenPairs.has(key)) {
      invalid('Danh sách điểm chứa cặp sinh viên và thành phần bị trùng.');
    }
    seenPairs.add(key);

    let valueScaled = null;
    if (entry.value !== null) {
      valueScaled = parseStrictNumberScaled(entry.value, 'Điểm');
      if (valueScaled < 0 || valueScaled > 1000) {
        invalid('Điểm phải nằm trong khoảng từ 0 đến 10.');
      }
    }

    normalized.push({ enrollmentId, componentId, valueScaled, key });
  }

  return { version: input.version, entries: normalized };
}

function saveScores(actor, id, input) {
  return withTransaction(async (tx) => {
    const course = await requireTeacher(tx, actor, id);
    const parsed = parseScoresInput(input);

    if (course.gradeVersion !== parsed.version) {
      throw new HttpError(
        409,
        'Bảng điểm đã được cập nhật bởi thao tác khác. Vui lòng tải lại trước khi lưu.',
        'STALE_VERSION'
      );
    }

    const enrollmentIds = [...new Set(parsed.entries.map((entry) => entry.enrollmentId))];
    const componentIds = [...new Set(parsed.entries.map((entry) => entry.componentId))];

    const [activeEnrollments, classComponents] = await Promise.all([
      tx.enrollment.findMany({
        where: { classId: course.id, withdrawnAt: null, id: { in: enrollmentIds } },
        select: { id: true },
      }),
      tx.gradeComponent.findMany({
        where: { classId: course.id, id: { in: componentIds } },
        select: { id: true },
      }),
    ]);

    if (activeEnrollments.length !== enrollmentIds.length) {
      throw new HttpError(
        409,
        'Danh sách điểm chứa sinh viên không còn học lớp học phần này.',
        'INVALID_ENROLLMENT'
      );
    }
    if (classComponents.length !== componentIds.length) {
      throw new HttpError(
        409,
        'Danh sách điểm chứa thành phần không thuộc lớp học phần này.',
        'INVALID_COMPONENT'
      );
    }

    const existingScores = await tx.score.findMany({
      where: {
        classId: course.id,
        enrollmentId: { in: enrollmentIds },
        componentId: { in: componentIds },
      },
      select: { enrollmentId: true, componentId: true, value: true },
    });
    const existingByKey = new Map(
      existingScores.map((score) => [
        `${score.enrollmentId.toLowerCase()}:${score.componentId.toLowerCase()}`,
        toScaledInt(score.value, 2),
      ])
    );

    const toDelete = [];
    const toUpsert = [];
    for (const entry of parsed.entries) {
      const currentScaled = existingByKey.has(entry.key) ? existingByKey.get(entry.key) : null;
      if (entry.valueScaled === currentScaled) continue;
      if (entry.valueScaled === null) {
        toDelete.push(entry);
      } else {
        toUpsert.push(entry);
      }
    }

    if (toDelete.length === 0 && toUpsert.length === 0) {
      return buildGradebook(tx, course);
    }

    for (let offset = 0; offset < toDelete.length; offset += BATCH_CHUNK_SIZE) {
      const chunk = toDelete.slice(offset, offset + BATCH_CHUNK_SIZE);
      const pairs = Prisma.join(
        chunk.map((entry) => Prisma.sql`(${entry.enrollmentId}::uuid, ${entry.componentId}::uuid)`)
      );
      await tx.$executeRaw`
        DELETE FROM "Score"
        WHERE "classId" = ${course.id}::uuid
          AND ("enrollmentId", "componentId") IN (${pairs})
      `;
    }

    for (let offset = 0; offset < toUpsert.length; offset += BATCH_CHUNK_SIZE) {
      const chunk = toUpsert.slice(offset, offset + BATCH_CHUNK_SIZE);
      const values = Prisma.join(
        chunk.map(
          (entry) =>
            Prisma.sql`(${randomUUID()}::uuid, ${course.id}::uuid, ${entry.enrollmentId}::uuid, ${entry.componentId}::uuid, ${formatScaled(entry.valueScaled)}::numeric(4,2), NOW(), NOW())`
        )
      );
      await tx.$executeRaw`
        INSERT INTO "Score" ("id", "classId", "enrollmentId", "componentId", "value", "createdAt", "updatedAt")
        VALUES ${values}
        ON CONFLICT ("enrollmentId", "componentId")
        DO UPDATE SET "value" = EXCLUDED."value", "updatedAt" = NOW()
      `;
    }

    const updatedCourse = await tx.courseClass.update({
      where: { id: course.id },
      data: { gradeVersion: { increment: 1 } },
      select: courseGradeSelect,
    });
    return buildGradebook(tx, updatedCourse);
  });
}

module.exports = { readGradebook, getGrades, setComponents, saveScores };
