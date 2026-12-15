BEGIN;
CREATE TYPE "Approval" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
ALTER TABLE "User" ADD COLUMN "approval" "Approval" NOT NULL DEFAULT 'APPROVED',
  ADD CONSTRAINT "student_review" CHECK ("role" = 'STUDENT' OR "approval" = 'APPROVED');

LOCK TABLE "Session" IN SHARE ROW EXCLUSIVE MODE;
UPDATE "Session" SET "revokedAt" = NOW()
WHERE "revokedAt" IS NULL AND "expiresAt" <= NOW();

WITH ranked AS (
  SELECT "id", ROW_NUMBER() OVER (
    PARTITION BY "userId" ORDER BY "createdAt" DESC, "id" DESC
  ) AS rn
  FROM "Session" WHERE "revokedAt" IS NULL
)
UPDATE "Session" AS s SET "revokedAt" = NOW()
FROM ranked AS r WHERE s."id" = r."id" AND r.rn > 1;

CREATE UNIQUE INDEX "Session_userId_active_key" ON "Session" ("userId") WHERE "revokedAt" IS NULL;
COMMIT;
