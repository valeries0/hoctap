const router = require('express').Router();
const { asyncHandler, HttpError } = require('../utils/http');

router.get('/', (req, res) => res.json({ ok: true }));
router.get('/db', asyncHandler(async (req, res) => {
  const prisma = require('../utils/prisma');
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ ok: true });
  } catch {
    throw new HttpError(503, 'Chưa kết nối được cơ sở dữ liệu', 'DB_UNAVAILABLE');
  }
}));

module.exports = router;
