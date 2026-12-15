const { setTimeout: delay } = require('node:timers/promises');
const prisma = require('../utils/prisma');
const { HttpError } = require('../utils/http');

const MAX_ATTEMPTS = 3;
const RETRYABLE_SQL_STATES = new Set(['40001', '40P01']);

function isRetryable(error) {
  return error.code === 'P2034' || RETRYABLE_SQL_STATES.has(error.code) ||
    (error.code === 'P2010' && RETRYABLE_SQL_STATES.has(error.meta?.code));
}

async function withTransaction(fn, options = {}) {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    try {
      return await prisma.$transaction(fn, { isolationLevel: 'ReadCommitted', ...options });
    } catch (error) {
      if (!isRetryable(error)) throw error;
      if (attempt === MAX_ATTEMPTS) {
        throw new HttpError(409, 'Dữ liệu đang được cập nhật đồng thời. Vui lòng tải lại và thử lại.', 'CONCURRENT_UPDATE');
      }
      await delay(25 * attempt + Math.floor(Math.random() * 25));
    }
  }
}

// Khi cần nhiều khóa, lấy User theo ID tăng dần trước CourseClass theo ID tăng dần.
async function lockUser(tx, id) {
  const [row] = await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${id}::uuid FOR UPDATE`;
  return row ?? null;
}

async function lockClass(tx, id) {
  const [row] = await tx.$queryRaw`SELECT "id" FROM "CourseClass" WHERE "id" = ${id}::uuid FOR UPDATE`;
  return row ?? null;
}

module.exports = { withTransaction, lockUser, lockClass };
