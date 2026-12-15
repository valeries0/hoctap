const learning = require('./learning');
const { listNotices, markNoticeRead } = require('./feedback');
const prisma = require('../utils/prisma');
const { HttpError } = require('../utils/http');
const { withTransaction } = require('./locking');
const { requireUser } = require('./permissions');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BATCH_CHUNK_SIZE = 500;

function validateUuid(value, label) {
  if (typeof value !== 'string' || !UUID_RE.test(value.trim())) {
    throw new HttpError(400, `${label} phải là UUID hợp lệ.`, 'VALIDATION');
  }
  return value.trim().toLowerCase();
}

async function insertNotificationsForResults(client, results) {
  if (results.length === 0) return 0;
  let created = 0;
  for (let offset = 0; offset < results.length; offset += BATCH_CHUNK_SIZE) {
    const chunk = results.slice(offset, offset + BATCH_CHUNK_SIZE);
    const { count } = await client.notification.createMany({
      data: chunk.map((result) => ({
        userId: result.enrollment.studentId,
        resultId: result.id,
        createdAt: result.createdAt,
      })),
      skipDuplicates: true,
    });
    created += count;
  }
  return created;
}

async function ensureNotifications(publicationId) {
  const id = validateUuid(publicationId, 'Mã bản công bố');
  const missingResults = await prisma.publicationResult.findMany({
    where: {
      publicationId: id,
      notification: { is: null },
    },
    select: {
      id: true,
      createdAt: true,
      enrollment: {
        select: { studentId: true },
      },
    },
  });
  const created = await insertNotificationsForResults(prisma, missingResults);
  return { created };
}

function listNotifications(actor) {
  return withTransaction(async (tx) => {
    const user = await requireUser(tx, actor);

    const missingResults = await tx.publicationResult.findMany({
      where: {
        enrollment: { studentId: user.id },
        notification: { is: null },
      },
      select: {
        id: true,
        createdAt: true,
        enrollment: {
          select: { studentId: true },
        },
      },
    });
    await insertNotificationsForResults(tx, missingResults);

    const notifications = await tx.notification.findMany({
      where: { userId: user.id },
      select: {
        id: true,
        createdAt: true,
        readAt: true,
        result: {
          select: {
            classId: true,
            enrollment: {
              select: { withdrawnAt: true },
            },
            publication: {
              select: {
                version: true,
                courseClass: {
                  select: { code: true, name: true },
                },
              },
            },
          },
        },
      },
      orderBy: [
        { createdAt: 'desc' },
        { result: { publication: { version: 'desc' } } },
        { id: 'desc' },
      ],
    });

    const classIds = [...new Set(notifications.map((item) => item.result.classId))];
    const minVersionByClass = new Map();
    if (classIds.length > 0) {
      const firstVersions = await tx.publication.groupBy({
        by: ['classId'],
        where: { classId: { in: classIds } },
        _min: { version: true },
      });
      for (const row of firstVersions) {
        minVersionByClass.set(row.classId, row._min.version);
      }
    }

    let unreadCount = 0;
    const items = notifications.map((item) => {
      const version = item.result.publication.version;
      const minVersion = minVersionByClass.get(item.result.classId);
      const kind = minVersion !== undefined && version > minVersion ? 'REPUBLISHED' : 'PUBLISHED';
      const canOpen = user.role === 'STUDENT' && item.result.enrollment.withdrawnAt === null;
      if (item.readAt === null) unreadCount += 1;
      return {
        id: item.id,
        classId: item.result.classId,
        classCode: item.result.publication.courseClass.code,
        className: item.result.publication.courseClass.name,
        version,
        kind,
        createdAt: item.createdAt,
        readAt: item.readAt,
        canOpen,
      };
    });

    const notices = await listNotices(tx, user);
    notices.push(...await learning.listNotices(tx, user));
    unreadCount += notices.filter(item => !item.readAt).length;
    items.push(...notices);
    items.sort((a, b) => b.createdAt - a.createdAt);
    return { unreadCount, items };
  });
}

function markRead(actor, id) {
  const notificationId = validateUuid(id, 'Mã thông báo');
  return withTransaction(async (tx) => {
    const user = await requireUser(tx, actor);
    const notification = await tx.notification.findFirst({
      where: { id: notificationId, userId: user.id },
      select: { id: true, readAt: true },
    });
    if (!notification) {
      const feedback = await markNoticeRead(tx, user, notificationId);
      if (feedback) return feedback;
      const notice = await learning.markNoticeRead(tx, user, notificationId);
      if (notice) return notice;
      throw new HttpError(404, 'Không tìm thấy thông báo.', 'NOT_FOUND');
    }
    if (notification.readAt !== null) {
      return { id: notification.id, readAt: notification.readAt };
    }
    const updated = await tx.notification.update({
      where: { id: notification.id },
      data: { readAt: new Date() },
      select: { id: true, readAt: true },
    });
    return { id: updated.id, readAt: updated.readAt };
  });
}

module.exports = { ensureNotifications, listNotifications, markRead };
