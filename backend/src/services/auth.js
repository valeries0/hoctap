const { createHash } = require('node:crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const prisma = require('../utils/prisma');
const { HttpError } = require('../utils/http');
const { withTransaction, lockUser } = require('./locking');
const { requireUser } = require('./permissions');
const { vietnamToday } = require('./timetable');

const HASH_COST = 12;
const SESSION_SECONDS = 8 * 60 * 60;
const userSelect = {
  id: true,
  code: true,
  email: true,
  fullName: true,
  phone: true,
  role: true,
  locked: true,
};

function invalidCredentials() {
  return new HttpError(401, 'Mã số, email hoặc mật khẩu không đúng.', 'INVALID_CREDENTIALS');
}

function wrongPassword() {
  return new HttpError(400, 'Mật khẩu hiện tại không đúng.', 'WRONG_PASSWORD');
}

function handleUniqueError(error) {
  if (error.code !== 'P2002') throw error;
  const target = error.meta?.target;
  const field = Array.isArray(target) && target.length === 1 ? target[0] : target;
  if (field === 'email' || field === 'User_email_key') {
    throw new HttpError(409, 'Email này đã được sử dụng.', 'EMAIL_TAKEN');
  }
  if (field === 'code' || field === 'User_code_key') {
    throw new HttpError(409, 'Mã số này đã được sử dụng.', 'CODE_TAKEN');
  }
  throw error;
}

async function createSession(tx, user) {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new HttpError(500, 'Máy chủ chưa được cấu hình xác thực.', 'INTERNAL');
  }
  const exp = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  const expiresAt = new Date(exp * 1000);
  const session = await tx.session.create({
    data: { userId: user.id, expiresAt },
    select: { id: true },
  });
  const token = jwt.sign({ sub: user.id, sid: session.id, exp }, secret, { algorithm: 'HS256' });
  return { token, expiresAt: expiresAt.toISOString(), user };
}

async function register(input) {
  const passwordHash = await bcrypt.hash(input.password, HASH_COST);
  return withTransaction(async (tx) => {
    if (!input.majorId || !await tx.major.findUnique({ where: { id: input.majorId } })) {
      throw new HttpError(400, 'Hãy chọn ngành đào tạo hợp lệ.', 'VALIDATION');
    }
    const user = await tx.user.create({
      data: {
        code: input.code.trim().toUpperCase(),
        email: input.email.trim().toLowerCase(),
        fullName: input.fullName.trim(),
        passwordHash,
        role: 'STUDENT',
        approval: 'PENDING',
        majorId: input.majorId,
      },
      select: userSelect,
    });
    return { user, approval: 'PENDING' };
  }).catch(handleUniqueError);
}

function sessionFingerprint(id) {
  return createHash('sha256').update(id).digest('hex');
}

async function login(input) {
  const identifier = input.identifier.trim();
  const where = identifier.includes('@')
    ? { email: identifier.toLowerCase() }
    : { code: identifier.toUpperCase() };
  const account = await prisma.user.findUnique({
    where,
    select: { id: true, passwordHash: true },
  });
  if (!account || !(await bcrypt.compare(input.password, account.passwordHash))) {
    throw invalidCredentials();
  }

  return withTransaction(async (tx) => {
    await lockUser(tx, account.id);
    // Kiểm lại thông tin đã xác thực sau khi lấy khóa để tránh cấp phiên bằng mật khẩu cũ.
    const user = await tx.user.findUnique({
      where: { id: account.id, ...where, passwordHash: account.passwordHash },
      select: { ...userSelect, approval: true },
    });
    if (!user) throw invalidCredentials();
    const profile = checkAccess(user);
    const now = new Date();
    await tx.session.updateMany({
      where: { userId: user.id, revokedAt: null, expiresAt: { lte: now } },
      data: { revokedAt: now },
    });
    const active = await tx.session.findFirst({
      where: { userId: user.id, revokedAt: null },
      select: { id: true, createdAt: true },
    });
    if (active) {
      // Không dùng claims sub/sid của access token cho vé xác nhận.
      const challenge = jwt.sign({ accountId: user.id, previous: sessionFingerprint(active.id) }, process.env.JWT_SECRET,
        { algorithm: 'HS256', audience: 'replace-session', expiresIn: 120 });
      return { code: 'SESSION_CONFLICT', message: 'Tài khoản đang đăng nhập ở phiên khác.',
        challenge, startedAt: active.createdAt };
    }
    return createSession(tx, profile);
  });
}

function checkAccess({ approval, ...user }) {
  if (user.locked) {
    throw new HttpError(403, 'Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.', 'ACCOUNT_LOCKED');
  }
  if (approval === 'PENDING') {
    throw new HttpError(403, 'Tài khoản đang chờ quản trị viên xét duyệt.', 'ACCOUNT_PENDING');
  }
  if (approval !== 'APPROVED') {
    throw new HttpError(403, 'Đăng ký đã bị từ chối. Vui lòng liên hệ quản trị viên.', 'ACCOUNT_REJECTED');
  }
  return user;
}

async function replaceSession({ challenge }) {
  const stale = () => new HttpError(409, 'Phiên đã thay đổi hoặc yêu cầu hết hạn. Hãy đăng nhập lại.', 'STALE_CHALLENGE');
  let claims;
  try {
    claims = jwt.verify(challenge, process.env.JWT_SECRET, { algorithms: ['HS256'], audience: 'replace-session' });
  } catch {
    throw stale();
  }
  const { accountId, previous } = claims;
  return withTransaction(async tx => {
    await lockUser(tx, accountId);
    const user = await tx.user.findUnique({
      where: { id: accountId }, select: { ...userSelect, approval: true },
    });
    if (!user || claims.exp * 1000 <= Date.now()) throw stale();
    const profile = checkAccess(user);
    const now = new Date();
    const active = await tx.session.findFirst({
      where: { userId: accountId, revokedAt: null, expiresAt: { gt: now } },
      select: { id: true },
    });
    if (!active || sessionFingerprint(active.id) !== previous) throw stale();
    await tx.session.update({
      where: { id: active.id },
      data: { revokedAt: now },
    });
    return createSession(tx, profile);
  });
}

async function logout(actor) {
  return withTransaction(async (tx) => {
    const user = await requireUser(tx, actor);
    await tx.session.update({
      where: { id: actor.sessionId, userId: user.id },
      data: { revokedAt: new Date() },
      select: { id: true },
    });
    return { ok: true };
  });
}

async function getMe(actor) {
  return withTransaction((tx) => requireUser(tx, actor));
}

async function updateMe(actor, input) {
  const data = {};
  if (input.fullName !== undefined) data.fullName = input.fullName.trim();
  if (input.email !== undefined) data.email = input.email.trim().toLowerCase();
  if (input.phone !== undefined) data.phone = input.phone === null ? null : input.phone.trim();

  return withTransaction(async (tx) => {
    const user = await requireUser(tx, actor);
    return tx.user.update({ where: { id: user.id }, data, select: userSelect });
  }).catch(handleUniqueError);
}

// Hồ sơ riêng không đi kèm tài khoản trong phiên đăng nhập hay danh sách lớp.
async function privateProfile(actor, changes) {
  return withTransaction(async (tx) => {
    // requireUser giữ khóa hàng khi gộp PATCH để hai cập nhật khác trường không ghi đè nhau.
    const { id } = await requireUser(tx, actor);
    const { profile } = await tx.user.findUniqueOrThrow({ where: { id }, select: { profile: true } });
    // Giữ dữ liệu tự khai cũ trong DB, chỉ dùng thông tin tổ chức do hệ thống quản lý.
    const publicFields = () => {
      const { major, faculty, ...rest } = profile;
      return rest;
    };
    if (!changes) return publicFields();
    for (const [key, value] of Object.entries(changes)) {
      if (value === null) delete profile[key];
      else profile[key] = value;
    }
    const today = vietnamToday();
    if (profile.birthDate > today || profile.identityIssuedOn > today) {
      throw new HttpError(400, 'Ngày sinh và ngày cấp không được ở tương lai.', 'VALIDATION');
    }
    if (profile.birthDate && profile.identityIssuedOn && profile.identityIssuedOn < profile.birthDate) {
      throw new HttpError(400, 'Ngày cấp không được trước ngày sinh.', 'VALIDATION');
    }
    await tx.user.update({ where: { id }, data: { profile }, select: { id: true } });
    return publicFields();
  });
}

async function changePassword(actor, input) {
  const account = await withTransaction(async (tx) => {
    const user = await requireUser(tx, actor);
    return tx.user.findUnique({ where: { id: user.id }, select: { passwordHash: true } });
  });
  if (!(await bcrypt.compare(input.currentPassword, account.passwordHash))) {
    throw wrongPassword();
  }
  const passwordHash = await bcrypt.hash(input.newPassword, HASH_COST);

  return withTransaction(async (tx) => {
    const user = await requireUser(tx, actor);
    return replacePassword(tx, user.id, { passwordHash: account.passwordHash }, passwordHash, wrongPassword);
  });
}

// Sau khi khóa hàng User, đổi mật khẩu và thu hồi phiên trong cùng giao dịch.
async function replacePassword(tx, id, condition, passwordHash, invalid) {
  const updated = await tx.user.updateMany({
    where: { id, ...condition },
    data: { passwordHash, resetHash: null, resetExpiresAt: null },
  });
  if (updated.count !== 1) throw invalid();
  await tx.session.updateMany({
    where: { userId: id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return { ok: true };
}

async function resetPassword({ token, newPassword }) {
  const invalid = () => new HttpError(400, 'Liên kết không hợp lệ hoặc đã hết hạn. Hãy xin cấp liên kết mới.', 'INVALID_RESET');
  const resetHash = createHash('sha256').update(token).digest('hex');
  const eligible = () => ({
    resetHash, resetExpiresAt: { gt: new Date() }, locked: false, approval: 'APPROVED',
    role: { in: ['TEACHER', 'STUDENT'] },
  });
  const account = await prisma.user.findUnique({ where: eligible(), select: { id: true } });
  if (!account) throw invalid();
  const passwordHash = await bcrypt.hash(newPassword, HASH_COST);
  return withTransaction(async tx => {
    await lockUser(tx, account.id);
    return replacePassword(tx, account.id, eligible(), passwordHash, invalid);
  });
}

module.exports = { resetPassword, register, login, replaceSession, logout, getMe, updateMe, privateProfile, changePassword };
