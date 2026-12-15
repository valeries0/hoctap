const jwt = require('jsonwebtoken');
const { z } = require('zod');
const prisma = require('../utils/prisma');
const { HttpError, asyncHandler } = require('../utils/http');

const claimsSchema = z.object({
  sub: z.uuid(),
  sid: z.uuid(),
  exp: z.number().int().positive(),
});

function unauthenticated() {
  return new HttpError(401, 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.', 'UNAUTHENTICATED');
}

function readClaims(header) {
  const match = /^Bearer +([^\s,]+)$/i.exec(header ?? '');
  if (!match) throw unauthenticated();
  if (!process.env.JWT_SECRET) {
    throw new HttpError(500, 'Máy chủ chưa được cấu hình xác thực.', 'INTERNAL');
  }
  let payload;
  try {
    payload = jwt.verify(match[1], process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) throw unauthenticated();
    throw error;
  }
  const claims = claimsSchema.safeParse(payload);
  if (!claims.success) throw unauthenticated();
  return claims.data;
}

const authenticate = asyncHandler(async (req, res, next) => {
  const { sub, sid, exp } = readClaims(req.get('Authorization'));
  const session = await prisma.session.findUnique({
    where: { id: sid, userId: sub, revokedAt: null },
    select: {
      id: true,
      expiresAt: true,
      user: { select: { id: true, role: true, locked: true, approval: true } },
    },
  });
  const now = Date.now();
  if (!session || session.user.approval !== 'APPROVED' || session.user.locked || session.expiresAt.getTime() <= now || exp * 1000 <= now) {
    throw unauthenticated();
  }
  req.user = { id: session.user.id, role: session.user.role, sessionId: session.id };
  next();
});

function allow(...roles) {
  return (req, res, next) => {
    if (!req.user) return next(unauthenticated());
    if (!roles.includes(req.user.role)) {
      return next(new HttpError(403, 'Bạn không có quyền thực hiện thao tác này.', 'FORBIDDEN'));
    }
    return next();
  };
}

module.exports = { authenticate, allow };
