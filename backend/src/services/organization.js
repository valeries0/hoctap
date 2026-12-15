const { HttpError } = require('../utils/http');
const { withTransaction, lockUser, lockClass } = require('./locking');
const { requireUser } = require('./permissions');
const prisma = require('../utils/prisma');

const unit = { id: true, code: true, name: true };
const person = { id: true, code: true, fullName: true };
const byCode = { code: 'asc' };
const missing = () => new HttpError(404, 'Không tìm thấy bản ghi trong cơ cấu đào tạo.', 'NOT_FOUND');
function conflict(message) {
  throw new HttpError(409, message, 'ORGANIZATION_CONFLICT');
}

async function catalog(tx = prisma) {
  const [faculties, majors, departments] = await Promise.all([
    tx.faculty.findMany({ orderBy: byCode }),
    tx.major.findMany({ orderBy: byCode }),
    tx.department.findMany({ orderBy: byCode }),
  ]);
  return { faculties, majors, departments };
}

function organization(actor) {
  return withTransaction(async tx => {
    await requireUser(tx, actor, 'ADMIN');
    const units = await catalog(tx);
    const [homerooms, users, classes] = await Promise.all([
      tx.homeroom.findMany({ orderBy: byCode }),
      tx.user.findMany({
        where: { approval: 'APPROVED', role: { in: ['TEACHER', 'STUDENT'] } },
        select: {
          ...person, role: true, locked: true, majorId: true, facultyId: true, homeroomId: true,
          departments: { select: { id: true }, orderBy: byCode },
        },
        orderBy: byCode,
      }),
      tx.courseClass.findMany({ select: { ...unit, teacherId: true, departmentId: true }, orderBy: byCode }),
    ]);
    return {
      ...units, homerooms, classes,
      users: users.map(({ departments, ...row }) => ({ ...row, departmentIds: departments.map(d => d.id) })),
    };
  });
}

function myOrganization(actor) {
  return withTransaction(async tx => {
    const user = await requireUser(tx, actor);
    const data = await tx.user.findUniqueOrThrow({
      where: { id: user.id },
      select: {
        faculty: true, major: { include: { faculty: true } }, departments: { orderBy: byCode },
        homeroom: { select: { id: true, code: true, cohort: true } },
      },
    });
    return { ...data, faculty: data.major?.faculty ?? data.faculty };
  });
}

function homerooms(actor) {
  return withTransaction(async tx => {
    const user = await requireUser(tx, actor);
    const where = user.role === 'STUDENT' ? { students: { some: { id: user.id } } }
      : user.role === 'TEACHER' ? { advisorId: user.id } : {};
    const rooms = await tx.homeroom.findMany({
      where, orderBy: byCode,
      select: {
        id: true, code: true, cohort: true, major: { select: { ...unit, faculty: true } },
        advisor: { select: person }, students: { select: person, orderBy: byCode },
      },
    });
    return { items: rooms.map(({ major: { faculty, ...major }, ...room }) => ({ ...room, major, faculty })) };
  });
}

async function write(actor, action) {
  try {
    return await withTransaction(async tx => {
      await requireUser(tx, actor, 'ADMIN');
      return action(tx);
    });
  } catch (err) {
    if (err.code === 'P2002') conflict('Mã này đã được sử dụng.');
    if (err.code === 'P2025' || err.code === 'P2003') throw missing();
    throw err;
  }
}

function createUnit(actor, model, data) {
  return write(actor, tx => tx[model].create({ data }));
}

async function lockRoom(tx, id) {
  await tx.$queryRaw`SELECT "id" FROM "Homeroom" WHERE "id" = ${id}::uuid FOR UPDATE`;
  const room = await tx.homeroom.findUnique({ where: { id } });
  if (!room) throw missing();
  return room;
}

function saveRoom(actor, id, data) {
  return write(actor, async tx => {
    await lockUser(tx, data.advisorId);
    const advisor = await tx.user.findUnique({ where: { id: data.advisorId, approval: 'APPROVED' }, select: { role: true, locked: true, facultyId: true } });
    const major = await tx.major.findUnique({ where: { id: data.majorId } });
    if (!advisor || !major) throw missing();
    if (advisor.role !== 'TEACHER' || advisor.locked || advisor.facultyId !== major.facultyId) {
      conflict('Cố vấn phải là giảng viên đang hoạt động thuộc khoa quản lý ngành.');
    }
    if (!id) return tx.homeroom.create({ data });
    const room = await lockRoom(tx, id);
    if (room.majorId !== data.majorId && await tx.user.count({ where: { homeroomId: id } })) {
      conflict('Hãy chuyển các sinh viên hiện tại trước khi đổi ngành của lớp.');
    }
    return tx.homeroom.update({ where: { id }, data });
  });
}

function assignUser(actor, id, data) {
  return write(actor, async tx => {
    await lockUser(tx, id);
    const user = await tx.user.findUnique({ where: { id, approval: 'APPROVED' }, select: { role: true, facultyId: true } });
    if (!user) throw missing();
    if (user.role === 'TEACHER' && data.facultyId) {
      if (user.facultyId !== data.facultyId && await tx.homeroom.count({ where: { advisorId: id } })) {
        conflict('Hãy chuyển cố vấn của các lớp hành chính trước khi đổi khoa.');
      }
      // Khoa công tác duy nhất. Bộ môn giảng dạy có thể thuộc nhiều khoa.
      const { facultyId, departmentIds } = data;
      const count = await tx.department.count({ where: { id: { in: departmentIds } } });
      if (count !== departmentIds.length) throw missing();
      return tx.user.update({
        where: { id }, select: person,
        data: { facultyId, departments: { set: departmentIds.map(id => ({ id })) } },
      });
    } else if (user.role === 'STUDENT' && data.majorId) {
      if (data.homeroomId && (await lockRoom(tx, data.homeroomId)).majorId !== data.majorId) {
        conflict('Lớp hành chính phải thuộc ngành của sinh viên.');
      }
    } else {
      conflict('Phân công không phù hợp với vai trò tài khoản.');
    }
    return tx.user.update({ where: { id }, data, select: person });
  });
}

function assignClass(actor, id, data) {
  return write(actor, async tx => {
    if (!await lockClass(tx, id)) throw missing();
    // Bộ môn phụ trách học phần độc lập với đơn vị công tác của người dạy.
    return tx.courseClass.update({ where: { id }, data, select: unit });
  });
}

function updateCredits(actor, id, data) {
  return write(actor, tx => tx.major.update({ where: { id }, data }));
}

module.exports = { updateCredits, catalog, organization, myOrganization, homerooms, createUnit, saveRoom, assignUser, assignClass };
