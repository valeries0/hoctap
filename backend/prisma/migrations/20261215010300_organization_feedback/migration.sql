-- AlterTable
ALTER TABLE "User" ADD COLUMN     "departmentId" UUID,
ADD COLUMN     "facultyId" UUID,
ADD COLUMN     "homeroomId" UUID,
ADD COLUMN     "majorId" UUID;

-- AlterTable
ALTER TABLE "CourseClass" ADD COLUMN     "departmentId" UUID;

-- CreateTable
CREATE TABLE "Faculty" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "Faculty_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Major" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "facultyId" UUID NOT NULL,

    CONSTRAINT "Major_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Department" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "facultyId" UUID NOT NULL,

    CONSTRAINT "Department_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Homeroom" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "cohort" TEXT NOT NULL,
    "majorId" UUID NOT NULL,
    "advisorId" UUID NOT NULL,

    CONSTRAINT "Homeroom_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Feedback" (
    "id" UUID NOT NULL,
    "authorId" UUID NOT NULL,
    "facultyId" UUID,
    "departmentId" UUID,
    "title" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reply" TEXT,
    "repliedAt" TIMESTAMPTZ(3),
    "responderId" UUID,

    CONSTRAINT "Feedback_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeedbackNotice" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "feedbackId" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "readAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FeedbackNotice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeedbackFile" (
    "id" UUID NOT NULL,
    "feedbackId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "data" BYTEA NOT NULL,

    CONSTRAINT "FeedbackFile_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Faculty_code_key" ON "Faculty"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Major_code_key" ON "Major"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Department_code_key" ON "Department"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Department_id_facultyId_key" ON "Department"("id", "facultyId");

-- CreateIndex
CREATE UNIQUE INDEX "Homeroom_code_key" ON "Homeroom"("code");

-- CreateIndex
CREATE INDEX "Homeroom_advisorId_idx" ON "Homeroom"("advisorId");

-- CreateIndex
CREATE UNIQUE INDEX "Homeroom_id_majorId_key" ON "Homeroom"("id", "majorId");

-- CreateIndex
CREATE INDEX "Feedback_authorId_createdAt_idx" ON "Feedback"("authorId", "createdAt");

-- CreateIndex
CREATE INDEX "Feedback_facultyId_createdAt_idx" ON "Feedback"("facultyId", "createdAt");

-- CreateIndex
CREATE INDEX "Feedback_departmentId_createdAt_idx" ON "Feedback"("departmentId", "createdAt");

-- CreateIndex
CREATE INDEX "FeedbackNotice_userId_readAt_idx" ON "FeedbackNotice"("userId", "readAt");

-- CreateIndex
CREATE UNIQUE INDEX "FeedbackNotice_userId_feedbackId_type_key" ON "FeedbackNotice"("userId", "feedbackId", "type");

-- CreateIndex
CREATE INDEX "FeedbackFile_feedbackId_idx" ON "FeedbackFile"("feedbackId");

-- CreateIndex
CREATE INDEX "User_homeroomId_idx" ON "User"("homeroomId");

-- CreateIndex
CREATE INDEX "User_facultyId_idx" ON "User"("facultyId");

-- CreateIndex
CREATE INDEX "User_departmentId_idx" ON "User"("departmentId");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_facultyId_fkey" FOREIGN KEY ("facultyId") REFERENCES "Faculty"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_majorId_fkey" FOREIGN KEY ("majorId") REFERENCES "Major"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_departmentId_facultyId_fkey" FOREIGN KEY ("departmentId", "facultyId") REFERENCES "Department"("id", "facultyId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_homeroomId_majorId_fkey" FOREIGN KEY ("homeroomId", "majorId") REFERENCES "Homeroom"("id", "majorId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "CourseClass" ADD CONSTRAINT "CourseClass_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Major" ADD CONSTRAINT "Major_facultyId_fkey" FOREIGN KEY ("facultyId") REFERENCES "Faculty"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Department" ADD CONSTRAINT "Department_facultyId_fkey" FOREIGN KEY ("facultyId") REFERENCES "Faculty"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Homeroom" ADD CONSTRAINT "Homeroom_majorId_fkey" FOREIGN KEY ("majorId") REFERENCES "Major"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Homeroom" ADD CONSTRAINT "Homeroom_advisorId_fkey" FOREIGN KEY ("advisorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Feedback" ADD CONSTRAINT "Feedback_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Feedback" ADD CONSTRAINT "Feedback_responderId_fkey" FOREIGN KEY ("responderId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Feedback" ADD CONSTRAINT "Feedback_facultyId_fkey" FOREIGN KEY ("facultyId") REFERENCES "Faculty"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Feedback" ADD CONSTRAINT "Feedback_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedbackNotice" ADD CONSTRAINT "FeedbackNotice_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedbackNotice" ADD CONSTRAINT "FeedbackNotice_feedbackId_fkey" FOREIGN KEY ("feedbackId") REFERENCES "Feedback"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedbackFile" ADD CONSTRAINT "FeedbackFile_feedbackId_fkey" FOREIGN KEY ("feedbackId") REFERENCES "Feedback"("id") ON DELETE CASCADE ON UPDATE CASCADE;


ALTER TABLE "Feedback" ADD CONSTRAINT "Feedback_one_destination"
  CHECK (num_nonnulls("facultyId", "departmentId") <= 1);

ALTER TABLE "User" ADD CONSTRAINT "User_academic_role" CHECK (
  ("role" = 'STUDENT' OR ("majorId" IS NULL AND "homeroomId" IS NULL)) AND
  ("role" = 'TEACHER' OR ("facultyId" IS NULL AND "departmentId" IS NULL)) AND
  ("homeroomId" IS NULL OR "majorId" IS NOT NULL) AND
  ("departmentId" IS NULL OR "facultyId" IS NOT NULL)
);
