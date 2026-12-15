const { withTransaction } = require('./locking');
const { requireUser } = require('./permissions');
const { HttpError } = require('../utils/http');

const pending = { status: 'PENDING' };
const cancel = () => ({ status: 'CANCELLED', finishedAt: new Date() });
const conflict = () => new HttpError(409, 'Công nợ đã thay đổi hoặc giao dịch đã kết thúc. Vui lòng kiểm tra lại.', 'PAYMENT_CHANGED');

// Cùng thứ tự khóa với đăng ký môn. Khóa chia sẻ cho phép nhiều sinh viên
// thanh toán đồng thời nhưng giữ nguyên đơn giá tới lúc commit.
function run(actor, role, fn) {
  return withTransaction(async tx => {
    const user = await requireUser(tx, actor, role);
    const [{ rate }] = await tx.$queryRaw`SELECT rate FROM "TuitionRate" WHERE id = 1 FOR SHARE`;
    return fn(tx, user, rate);
  });
}

function changeRate(actor, rate) {
  return withTransaction(async tx => {
    await requireUser(tx, actor, 'ADMIN');
    const changed = await tx.tuitionRate.updateMany({ where: { id: 1, rate: { not: rate } }, data: { rate } });
    if (changed.count) await tx.tuitionPayment.updateMany({ where: pending, data: cancel() });
    return { rate };
  });
}

async function invalidateTerm(tx, studentId, { academicYear, semester }) {
  await tx.tuitionPayment.updateMany({
    where: { studentId, academicYear, semester, ...pending }, data: cancel(),
  });
}

function studentReport(actor) {
  return run(actor, 'STUDENT', async (tx, user, rate) => {
    const studentId = user.id;
    const rows = await tx.enrollment.findMany({
      where: { studentId, OR: [{ withdrawnAt: null }, { paymentId: { not: null } }] },
      select: {
        withdrawnAt: true, payment: { select: { rate: true } },
        courseClass: { select: { code: true, name: true, academicYear: true, semester: true, credits: true } },
      },
      orderBy: [{ courseClass: { academicYear: 'desc' } }, { courseClass: { semester: 'desc' } }, { courseClass: { code: 'asc' } }],
    });
    const terms = new Map();
    for (const { courseClass, payment, withdrawnAt } of rows) {
      const { academicYear, semester, code, name, credits } = courseClass;
      const key = JSON.stringify([academicYear, semester]);
      const term = terms.get(key) ?? { academicYear, semester, paid: 0, due: 0, items: [] };
      const price = payment?.rate ?? rate;
      const amount = credits * price;
      term[payment ? 'paid' : 'due'] += amount;
      term.items.push({ code, name, credits, amount, rate: price, paid: Boolean(payment), withdrawn: Boolean(withdrawnAt) });
      terms.set(key, term);
    }
    const payments = await tx.tuitionPayment.findMany({ where: { studentId }, orderBy: { createdAt: 'desc' } });
    const transactions = payments.map(({ id, academicYear, semester, amount, status, createdAt, finishedAt }) =>
      ({ id, academicYear, semester, amount: Number(amount), status, createdAt, finishedAt, fullName: user.fullName }));
    return { rate, terms: [...terms.values()], transactions };
  });
}

function adminReport(actor) {
  return run(actor, 'ADMIN', async (tx, user, rate) => {
    const terms = await tx.$queryRaw`
      SELECT c."academicYear", c.semester,
        SUM(CASE WHEN p.id IS NOT NULL THEN p.rate::bigint*c.credits ELSE 0 END) AS paid,
        SUM(CASE WHEN p.id IS NULL THEN ${rate}::bigint*c.credits ELSE 0 END) AS due
      FROM "Enrollment" e JOIN "CourseClass" c ON c.id=e."classId"
      LEFT JOIN "TuitionPayment" p ON p.id=e."paymentId"
      WHERE e."withdrawnAt" IS NULL OR p.id IS NOT NULL
      GROUP BY 1,2 ORDER BY 1 DESC,2 DESC`;
    return { rate, terms: terms.map(t => ({ ...t, paid: Number(t.paid), due: Number(t.due) })) };
  });
}

function unpaid(studentId, { academicYear, semester }) {
  return { studentId, withdrawnAt: null, paymentId: null, courseClass: { academicYear, semester } };
}

async function balance(tx, where, rate) {
  const rows = await tx.enrollment.findMany({ where, select: { courseClass: { select: { credits: true } } } });
  return rows.reduce((sum, row) => sum + row.courseClass.credits * rate, 0);
}

function start(actor, term) {
  return run(actor, 'STUDENT', async (tx, { id: studentId }, rate) => {
    const amount = await balance(tx, unpaid(studentId, term), rate);
    if (!amount || amount >= 1e15) throw conflict();
    const where = { studentId, ...term, ...pending };
    const payment = await tx.tuitionPayment.findFirst({ where }) ??
      await tx.tuitionPayment.create({ data: { ...where, rate, amount } });
    return { id: payment.id, ...term, amount: Number(payment.amount) };
  });
}

function finish(actor, id, pay) {
  return run(actor, 'STUDENT', async (tx, { id: studentId }, rate) => {
    const payment = await tx.tuitionPayment.findFirst({ where: { id, studentId } });
    if (!payment) throw new HttpError(404, 'Không tìm thấy giao dịch.', 'NOT_FOUND');
    if (payment.status !== 'PENDING') throw conflict();
    if (pay) {
      const where = unpaid(studentId, payment);
      if (rate !== payment.rate || await balance(tx, where, rate) !== Number(payment.amount)) throw conflict();
      await tx.enrollment.updateMany({ where, data: { paymentId: id } });
    }
    return tx.tuitionPayment.update({
      where: { id }, data: pay ? { status: 'PAID', finishedAt: new Date() } : cancel(),
      select: { id: true, status: true },
    });
  });
}

module.exports = { invalidateTerm, studentReport, adminReport, changeRate, start, finish };
