const { randomUUID } = require('node:crypto');
const { Prisma } = require('@prisma/client');
const { HttpError } = require('../utils/http');
const { withTransaction } = require('./locking');
const { requireTeacher, requireEnrollment } = require('./permissions');
const { dateString } = require('./schedule');

const personSelect = { id: true, code: true, fullName: true };
const sessionSelect = { id: true, date: true, version: true };
const VALID_STATUSES = new Set(['PRESENT', 'ABSENT', 'EXCUSED']);
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const UPSERT_CHUNK_SIZE = 500;

function invalid(message) {
  throw new HttpError(400, message, 'VALIDATION');
}

function parseDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    invalid('Ngày buổi học phải có dạng YYYY-MM-DD.');
  }
  const time = Date.parse(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(time) || dateString(time) !== value) {
    invalid('Ngày buổi học không hợp lệ.');
  }
  return new Date(time);
}

function lessonDto(session) {
  return {
    id: session.id,
    date: dateString(session.date),
    version: session.version,
  };
}

function validateSaveInput(input) {
  if (!input || typeof input !== 'object') {
    invalid('Dữ liệu điểm danh không hợp lệ.');
  }
  const { version, entries } = input;
  if (!Number.isInteger(version) || version < 0) {
    invalid('Phiên bản buổi học phải là số nguyên không âm.');
  }
  if (!Array.isArray(entries) || entries.length < 1 || entries.length > 10000) {
    invalid('Danh sách điểm danh phải có từ 1 đến 10000 bản ghi.');
  }
  const seen = new Set();
  for (const entry of entries) {
    if (!entry || typeof entry.enrollmentId !== 'string' || !UUID_PATTERN.test(entry.enrollmentId)) {
      invalid('Mã đăng ký học phần không hợp lệ.');
    }
    if (seen.has(entry.enrollmentId)) {
      invalid('Danh sách điểm danh không được trùng mã đăng ký.');
    }
    if (!VALID_STATUSES.has(entry.status)) {
      invalid('Trạng thái điểm danh không hợp lệ.');
    }
    seen.add(entry.enrollmentId);
  }
  return { version, entries };
}

async function findSession(tx, classId, sessionId) {
  const session = await tx.classSession.findUnique({
    where: { id_classId: { id: sessionId, classId } },
    select: sessionSelect,
  });
  if (!session) {
    throw new HttpError(404, 'Không tìm thấy buổi học trong lớp học phần này.', 'NOT_FOUND');
  }
  return session;
}

async function buildSessionAttendance(tx, classId, session) {
  const enrollments = await tx.enrollment.findMany({
    where: { classId, withdrawnAt: null },
    select: {
      id: true,
      student: { select: personSelect },
      attendances: {
        where: { sessionId: session.id, classId },
        select: { status: true },
        take: 1,
      },
    },
    orderBy: { student: { code: 'asc' } },
  });
  return {
    session: lessonDto(session),
    rows: enrollments.map((enrollment) => ({
      enrollmentId: enrollment.id,
      student: enrollment.student,
      status: enrollment.attendances[0]?.status ?? null,
    })),
  };
}

function listSessions(actor, id) {
  return withTransaction(async (tx) => {
    await tx.$executeRaw`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ`;
    await requireTeacher(tx, actor, id);
    const sessions = await tx.classSession.findMany({
      where: { classId: id },
      select: sessionSelect,
      orderBy: { date: 'asc' },
    });
    return { items: sessions.map(lessonDto) };
  });
}

async function createSession(actor, id, input) {
  try {
    return await withTransaction(async (tx) => {
      const course = await requireTeacher(tx, actor, id);
      const date = parseDate(input?.date);
      const day = dateString(date);
      if (day < dateString(course.startsOn) || day > dateString(course.endsOn)) {
        invalid('Ngày buổi học phải nằm trong khoảng thời gian của lớp học phần.');
      }
      const existing = await tx.classSession.findUnique({
        where: { classId_date: { classId: id, date } },
        select: { id: true },
      });
      if (existing) {
        throw new HttpError(409, 'Lớp học phần đã có buổi học trong ngày này.', 'SESSION_EXISTS');
      }
      const session = await tx.classSession.create({
        data: { classId: id, date },
        select: sessionSelect,
      });
      return lessonDto(session);
    });
  } catch (error) {
    const target = error.meta?.target;
    if (
      error.code === 'P2002' &&
      (!error.meta?.modelName || error.meta.modelName === 'ClassSession') &&
      ((Array.isArray(target) && target.length === 2 && target.includes('classId') && target.includes('date')) ||
        target === 'ClassSession_classId_date_key')
    ) {
      throw new HttpError(409, 'Lớp học phần đã có buổi học trong ngày này.', 'SESSION_EXISTS');
    }
    throw error;
  }
}

function readAttendance(actor, id, sessionId) {
  return withTransaction(async (tx) => {
    await tx.$executeRaw`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ`;
    await requireTeacher(tx, actor, id);
    const session = await findSession(tx, id, sessionId);
    return buildSessionAttendance(tx, id, session);
  });
}

function saveAttendance(actor, id, sessionId, input) {
  return withTransaction(async (tx) => {
    await requireTeacher(tx, actor, id);
    const { version, entries } = validateSaveInput(input);
    const session = await findSession(tx, id, sessionId);
    if (session.version !== version) {
      throw new HttpError(
        409,
        'Dữ liệu điểm danh của buổi học đã thay đổi. Vui lòng tải lại trước khi lưu.',
        'STALE_VERSION',
      );
    }
    const enrollmentIds = entries.map((entry) => entry.enrollmentId);
    const activeEnrollments = await tx.enrollment.findMany({
      where: {
        id: { in: enrollmentIds },
        classId: id,
        withdrawnAt: null,
      },
      select: { id: true },
    });
    if (activeEnrollments.length !== enrollmentIds.length) {
      throw new HttpError(
        409,
        'Có sinh viên không còn đăng ký học hoặc không thuộc lớp học phần này.',
        'INVALID_ENROLLMENT',
      );
    }
    for (let offset = 0; offset < entries.length; offset += UPSERT_CHUNK_SIZE) {
      const chunk = entries.slice(offset, offset + UPSERT_CHUNK_SIZE);
      const values = Prisma.join(
        chunk.map((entry) =>
          Prisma.sql`(${randomUUID()}::uuid, ${id}::uuid, ${session.id}::uuid, ${entry.enrollmentId}::uuid, ${entry.status}::"AttendanceStatus", NOW(), NOW())`,
        ),
      );
      await tx.$executeRaw`
        INSERT INTO "Attendance" ("id", "classId", "sessionId", "enrollmentId", "status", "createdAt", "updatedAt")
        VALUES ${values}
        ON CONFLICT ("sessionId", "enrollmentId")
        DO UPDATE SET "status" = EXCLUDED."status", "updatedAt" = NOW()
      `;
    }
    const updated = await tx.classSession.update({
      where: { id_classId: { id: session.id, classId: id } },
      data: { version: { increment: 1 } },
      select: sessionSelect,
    });
    return buildSessionAttendance(tx, id, updated);
  });
}

function myAttendance(actor, id) {
  return withTransaction(async (tx) => {
    await tx.$executeRaw`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ`;
    const enrollment = await requireEnrollment(tx, actor, id);
    const sessions = await tx.classSession.findMany({
      where: { classId: id },
      select: {
        id: true,
        date: true,
        attendances: {
          where: { enrollmentId: enrollment.id, classId: id },
          select: { status: true },
          take: 1,
        },
      },
      orderBy: { date: 'asc' },
    });
    let present = 0;
    let absent = 0;
    let excused = 0;
    let unmarked = 0;
    const items = sessions.map((session) => {
      const status = session.attendances[0]?.status ?? null;
      if (status === 'PRESENT') present += 1;
      else if (status === 'ABSENT') absent += 1;
      else if (status === 'EXCUSED') excused += 1;
      else unmarked += 1;
      return {
        sessionId: session.id,
        date: dateString(session.date),
        status,
      };
    });
    return { present, absent, excused, unmarked, items };
  });
}

module.exports = { listSessions, createSession, readAttendance, saveAttendance, myAttendance };
