const { HttpError } = require('../utils/http');
const { withTransaction } = require('./locking');
const { requireUser } = require('./permissions');

const person = { id: true, fullName: true, code: true };
const unit = { id: true, name: true, code: true };
const fields = {
  id: true, title: true, topic: true, body: true, createdAt: true,
  reply: true, repliedAt: true, responder: { select: person }, author: { select: person },
  faculty: { select: unit }, department: { select: unit },
  files: { select: { id: true, name: true } },
};

function notFound() {
  return new HttpError(404, 'Không tìm thấy phản hồi hoặc bạn không còn quyền xem.', 'NOT_FOUND');
}

// Đối chiếu đơn vị hiện tại, không dựa vào khoa tự khai trong hồ sơ.
function inboxScope(user) {
  if (user.role === 'ADMIN') return { facultyId: null, departmentId: null };
  if (user.role !== 'TEACHER') return { id: { in: [] } };
  const member = { teachers: { some: { id: user.id } } };
  return { OR: [{ faculty: member }, { department: member }] };
}

function visible(user) {
  return { OR: [{ authorId: user.id }, inboxScope(user)] };
}

function destinations(actor) {
  return withTransaction(async tx => {
    const user = await requireUser(tx, actor, ['TEACHER', 'STUDENT']);
    const where = { teachers: { some: { role: 'TEACHER', locked: false, id: { not: user.id } } } };
    const faculties = await tx.faculty.findMany({ where, select: unit, orderBy: { name: 'asc' } });
    const departments = await tx.department.findMany({ where, select: unit, orderBy: { name: 'asc' } });
    const admin = await tx.user.findFirst({ where: { role: 'ADMIN', locked: false }, select: { id: true } });
    return { faculties, departments, system: Boolean(admin) };
  });
}

function list(actor) {
  return withTransaction(async tx => {
    const user = await requireUser(tx, actor);
    const items = await tx.feedback.findMany({
      where: visible(user), select: fields, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    return { items };
  });
}

function submit(actor, input, files) {
  return withTransaction(async tx => {
    const user = await requireUser(tx, actor, ['STUDENT', 'TEACHER']);
    const { title, topic, body, target } = input;
    const destination = target === 'SYSTEM' ? {} : target.startsWith('FACULTY:')
      ? { facultyId: target.slice('FACULTY:'.length) }
      : { departmentId: target.slice('DEPARTMENT:'.length) };
    // Giữ người nhận hệ thống đến khi ghi xong thông báo, kể cả khi có tác vụ dọn tài khoản.
    const recipients = target === 'SYSTEM' ? await tx.$queryRaw`
      SELECT id FROM "User" WHERE role = 'ADMIN' AND NOT locked ORDER BY id FOR KEY SHARE
    ` : await tx.user.findMany({
      where: {
        ...(destination.departmentId ? { departments: { some: { id: destination.departmentId } } } : destination),
        role: 'TEACHER',
        locked: false, id: { not: user.id },
      },
      select: { id: true },
    });
    if (!recipients.length) {
      throw new HttpError(409, 'Đơn vị chưa có người tiếp nhận. Hãy chọn đơn vị khác.', 'NO_RECIPIENTS');
    }
    // Lưu hộp thư cùng phản hồi. Người nhận chỉ thấy thông báo khi giao dịch thành công.
    return tx.feedback.create({
      data: {
        authorId: user.id, ...destination, title: title || topic, topic, body,
        files: { create: files },
        notices: { create: recipients.map(row => ({ userId: row.id, type: 'FEEDBACK' })) },
      },
      select: fields,
    });
  });
}

function reply(actor, id, text) {
  return withTransaction(async tx => {
    const user = await requireUser(tx, actor, ['TEACHER', 'ADMIN']);
    const where = { id, authorId: { not: user.id }, AND: [inboxScope(user)] };
    const item = await tx.feedback.findFirst({ where, select: { authorId: true } });
    if (!item) throw notFound();
    const result = await tx.feedback.updateMany({
      where: { ...where, repliedAt: null },
      data: { responderId: user.id, repliedAt: new Date(), reply: text },
    });
    if (!result.count) {
      throw new HttpError(409, 'Phản hồi này đã được trả lời. Hãy tải lại để xem.', 'ALREADY_REPLIED');
    }
    await tx.feedbackNotice.create({ data: { userId: item.authorId, feedbackId: id, type: 'REPLY' } });
    return tx.feedback.findUniqueOrThrow({ where: { id }, select: fields });
  });
}

function download(actor, id, fileId) {
  return withTransaction(async tx => {
    const user = await requireUser(tx, actor);
    const file = await tx.feedbackFile.findFirst({
      where: { id: fileId, feedbackId: id, feedback: visible(user) },
      select: { name: true, data: true },
    });
    if (!file) throw notFound();
    return file;
  });
}

function noticeScope(user) {
  return {
    userId: user.id,
    OR: [
      { type: 'REPLY', feedback: { authorId: user.id } },
      { type: 'FEEDBACK', feedback: inboxScope(user) },
    ],
  };
}

async function listNotices(tx, user) {
  const records = await tx.feedbackNotice.findMany({
    where: noticeScope(user),
    select: {
      id: true, feedbackId: true, type: true, createdAt: true, readAt: true, feedback: { select: { title: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
  return records.map(({ feedback, ...row }) => ({ ...row, title: feedback.title }));
}

async function countUnreadNotices(tx, user) {
  return tx.feedbackNotice.count({ where: { ...noticeScope(user), readAt: null } });
}

async function markNoticeRead(tx, user, id) {
  const notice = await tx.feedbackNotice.findFirst({
    where: { id, ...noticeScope(user) }, select: { id: true, readAt: true },
  });
  if (!notice || notice.readAt) return notice;
  return tx.feedbackNotice.update({
    where: { id }, data: { readAt: new Date() }, select: { id: true, readAt: true },
  });
}

module.exports = { destinations, list, submit, reply, download, listNotices, countUnreadNotices, markNoticeRead };
