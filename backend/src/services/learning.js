const { HttpError } = require('../utils/http');
const { withTransaction } = require('./locking');
const { requireUser, requireTeacher } = require('./permissions');
const prisma = require('../utils/prisma');

const fields = {
  id: true, title: true, message: true, url: true, fileName: true, fileSize: true, createdAt: true,
  author: { select: { fullName: true } },
  class: { select: { id: true, name: true, code: true } },
};
const chunkSize = 1024 * 1024;
const notFound = () => new HttpError(404, 'Không tìm thấy nội dung hoặc bạn không còn quyền xem.', 'NOT_FOUND');

// Mỗi lần xem đều xét phân công hiện tại, kể cả khi người dùng còn giữ liên kết cũ.
function scope(user, announcement) {
  if (announcement) {
    if (user.role === 'ADMIN') return { homeroomId: { not: null } };
    return { homeroom: user.role === 'TEACHER'
      ? { advisorId: user.id }
      : { students: { some: { id: user.id } } } };
  }
  if (user.role === 'ADMIN') return { homeroomId: null };
  const course = user.role === 'TEACHER'
    ? { teacherId: user.id }
    : { enrollments: { some: { studentId: user.id, withdrawnAt: null } } };
  return { homeroomId: null, OR: [{ classId: null }, { class: course }] };
}

function list(actor, { classId, homeroomId }) {
  return withTransaction(async tx => {
    const user = await requireUser(tx, actor);
    const filter = homeroomId ? { homeroomId } : classId ? { classId } : {};
    const items = await tx.learningPost.findMany({
      where: { ...scope(user, Boolean(homeroomId)), ...filter },
      select: fields, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    return { items };
  });
}

async function recipients(tx, actor, { classId, homeroomId }) {
  if (homeroomId) {
    await requireUser(tx, actor, 'TEACHER');
    const [room] = await tx.$queryRaw`SELECT "advisorId" FROM "Homeroom" WHERE id = ${homeroomId}::uuid FOR UPDATE`;
    if (!room || room.advisorId !== actor.id) {
      throw new HttpError(403, 'Chỉ cố vấn của lớp mới được đăng thông báo.', 'FORBIDDEN');
    }
    return tx.user.findMany({ where: { homeroomId, role: 'STUDENT' }, select: { id: true } });
  }
  if (classId) {
    await requireTeacher(tx, actor, classId);
    return tx.user.findMany({
      where: { role: 'STUDENT', enrollments: { some: { classId, withdrawnAt: null } } }, select: { id: true },
    });
  }
  await requireUser(tx, actor, 'ADMIN');
  return [];
}

function publish(actor, input, file) {
  return withTransaction(async tx => {
    const students = await recipients(tx, actor, input);
    const post = await tx.learningPost.create({
      data: {
        ...input, authorId: actor.id, fileName: file?.name, fileSize: file?.data.length,
      },
      select: fields,
    });
    // Chia khối để tránh việc Prisma phải mã hóa cả tệp lớn trong một truy vấn.
    if (file) {
      for (let offset = 0; offset < file.data.length; offset += chunkSize) {
        await tx.learningChunk.create({
          data: {
            postId: post.id, position: offset / chunkSize, data: file.data.subarray(offset, offset + chunkSize),
          },
          select: { position: true },
        });
      }
    }
    if (students.length) {
      await tx.learningNotice.createMany({ data: students.map(s => ({ userId: s.id, postId: post.id })) });
    }
    return post;
  }, { timeout: 30000 });
}

async function download(actor, id, announcement) {
  const post = await withTransaction(async tx => {
    const user = await requireUser(tx, actor);
    const row = await tx.learningPost.findFirst({
      where: { id, ...scope(user, announcement), fileName: { not: null } },
      select: { fileName: true, fileSize: true },
    });
    if (!row) throw notFound();
    return row;
  });
  // Tệp bất biến. Đọc từng khối ngoài giao dịch để không giữ khóa theo tốc độ mạng.
  async function* stream() {
    for (let position = 0; position * chunkSize < post.fileSize; position++) {
      const chunk = await prisma.learningChunk.findUniqueOrThrow({
        where: { postId_position: { postId: id, position } }, select: { data: true },
      });
      yield chunk.data;
    }
  }
  return { ...post, stream };
}

function noticeScope(user) {
  return {
    userId: user.id,
    post: { OR: [
      { homeroom: { students: { some: { id: user.id, role: 'STUDENT' } } } },
      { class: { enrollments: { some: { studentId: user.id, withdrawnAt: null, student: { role: 'STUDENT' } } } } },
    ] },
  };
}

async function listNotices(tx, user) {
  const rows = await tx.learningNotice.findMany({
    where: noticeScope(user),
    select: {
      id: true, readAt: true, createdAt: true, postId: true,
      post: { select: {
        title: true, homeroomId: true, classId: true,
        class: { select: { code: true } }, homeroom: { select: { code: true } },
      } },
    },
  });
  return rows.map(({ post, postId, ...notice }) => ({
    ...notice, className: post.title, canOpen: true,
    ...(post.homeroomId
      ? { kind: 'ANNOUNCEMENT', announcementId: postId, homeroomId: post.homeroomId, classCode: post.homeroom.code }
      : { kind: 'MATERIAL', materialId: postId, classId: post.classId, classCode: post.class.code }),
  }));
}

function countUnreadNotices(tx, user) {
  return tx.learningNotice.count({ where: { ...noticeScope(user), readAt: null } });
}

async function markNoticeRead(tx, user, id) {
  const select = { id: true, readAt: true };
  const row = await tx.learningNotice.findFirst({ where: { ...noticeScope(user), id }, select });
  if (!row || row.readAt) return row;
  return tx.learningNotice.update({ where: { id }, data: { readAt: new Date() }, select });
}

module.exports = { list, publish, download, listNotices, countUnreadNotices, markNoticeRead };
