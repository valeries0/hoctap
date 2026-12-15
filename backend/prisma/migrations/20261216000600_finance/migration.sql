BEGIN;
ALTER TABLE "Major" ADD COLUMN "totalCredits" INTEGER NOT NULL DEFAULT 130 CHECK ("totalCredits" > 0);
ALTER TABLE "CourseClass" ADD COLUMN credits INTEGER CHECK (credits > 0);
UPDATE "CourseClass" SET credits = 2 + floor(random()*3)::integer;
ALTER TABLE "CourseClass" ALTER COLUMN credits SET NOT NULL;
CREATE TABLE "TuitionRate" (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  rate INTEGER NOT NULL DEFAULT 800000 CHECK (rate > 0)
);
INSERT INTO "TuitionRate" DEFAULT VALUES;
CREATE TABLE "TuitionPayment" (
  id UUID PRIMARY KEY,
  "studentId" UUID NOT NULL REFERENCES "User"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  "academicYear" TEXT NOT NULL,
  semester TEXT NOT NULL,
  rate INTEGER NOT NULL CHECK (rate > 0),
  amount DECIMAL(15,0) NOT NULL CHECK (amount > 0),
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','PAID','CANCELLED')),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "finishedAt" TIMESTAMPTZ(3),
  CHECK ((status = 'PENDING') = ("finishedAt" IS NULL))
);
CREATE UNIQUE INDEX "pending_term" ON "TuitionPayment" ("studentId","academicYear",semester) WHERE status='PENDING';
CREATE INDEX "TuitionPayment_studentId_createdAt_idx" ON "TuitionPayment" ("studentId","createdAt");
ALTER TABLE "Enrollment" ADD COLUMN "paymentId" UUID REFERENCES "TuitionPayment"(id) ON DELETE RESTRICT ON UPDATE CASCADE;
COMMIT;
