BEGIN;

CREATE TYPE "Role" AS ENUM ('STUDENT', 'TEACHER', 'ADMIN');
CREATE TYPE "AttendanceStatus" AS ENUM ('PRESENT', 'ABSENT', 'EXCUSED');

CREATE TABLE "User" (
  "id" UUID NOT NULL,
  "code" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "fullName" TEXT NOT NULL,
  "phone" TEXT,
  "passwordHash" TEXT NOT NULL,
  "role" "Role" NOT NULL DEFAULT 'STUDENT',
  "locked" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "User_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "User_code_check" CHECK ("code" COLLATE "C" ~ '^[A-Z0-9_-]{3,32}$'),
  CONSTRAINT "User_email_check" CHECK (
    char_length("email") BETWEEN 1 AND 254
    AND "email" = lower(btrim("email"))
    AND "email" !~ '[[:space:]]'
  )
);

CREATE TABLE "Session" (
  "id" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "expiresAt" TIMESTAMPTZ(3) NOT NULL,
  "revokedAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Session_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Session_expiresAt_check" CHECK ("expiresAt" > "createdAt"),
  CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "CourseClass" (
  "id" UUID NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "semester" TEXT NOT NULL,
  "academicYear" TEXT NOT NULL,
  "startsOn" DATE NOT NULL,
  "endsOn" DATE NOT NULL,
  "capacity" INTEGER NOT NULL,
  "isOpen" BOOLEAN NOT NULL DEFAULT false,
  "teacherId" UUID NOT NULL,
  "gradeVersion" INTEGER NOT NULL DEFAULT 0,
  "publishedVersion" INTEGER,
  "publishedAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "CourseClass_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CourseClass_code_check" CHECK ("code" COLLATE "C" ~ '^[A-Z0-9._-]{1,32}$'),
  CONSTRAINT "CourseClass_capacity_check" CHECK ("capacity" BETWEEN 1 AND 10000),
  CONSTRAINT "CourseClass_dates_check" CHECK ("startsOn" <= "endsOn"),
  CONSTRAINT "CourseClass_gradeVersion_check" CHECK ("gradeVersion" >= 0),
  CONSTRAINT "CourseClass_publication_check" CHECK (
    ("publishedVersion" IS NULL AND "publishedAt" IS NULL)
    OR ("publishedVersion" IS NOT NULL AND "publishedAt" IS NOT NULL
      AND "publishedVersion" BETWEEN 0 AND "gradeVersion")
  ),
  CONSTRAINT "CourseClass_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "ScheduleSlot" (
  "id" UUID NOT NULL,
  "classId" UUID NOT NULL,
  "weekday" INTEGER NOT NULL,
  "startMinute" INTEGER NOT NULL,
  "endMinute" INTEGER NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ScheduleSlot_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ScheduleSlot_weekday_check" CHECK ("weekday" BETWEEN 1 AND 7),
  CONSTRAINT "ScheduleSlot_minutes_check" CHECK (
    0 <= "startMinute" AND "startMinute" < "endMinute" AND "endMinute" <= 1440
  ),
  CONSTRAINT "ScheduleSlot_classId_fkey" FOREIGN KEY ("classId") REFERENCES "CourseClass" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "ScheduleSlot_classId_weekday_startMinute_endMinute_key" ON "ScheduleSlot" ("classId", "weekday", "startMinute", "endMinute");
CREATE INDEX "ScheduleSlot_weekday_startMinute_endMinute_idx" ON "ScheduleSlot" ("weekday", "startMinute", "endMinute");

-- Khóa lớp trước khi đối chiếu các khoảng nửa mở trong cùng ngày.
-- Dùng search_path của schema đang triển khai cho cả các lần gọi sau.
CREATE FUNCTION "checkScheduleSlotOverlap"() RETURNS trigger
LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
BEGIN
  PERFORM 1 FROM "CourseClass" WHERE "id" = NEW."classId" FOR UPDATE;
  IF EXISTS (
    SELECT 1 FROM "ScheduleSlot" AS s
    WHERE s."classId" = NEW."classId"
      AND s."weekday" = NEW."weekday"
      AND s."id" <> NEW."id"
      AND s."startMinute" < NEW."endMinute"
      AND NEW."startMinute" < s."endMinute"
  ) THEN
    RAISE EXCEPTION 'Các ca học trong cùng lớp không được chồng giờ.'
      USING ERRCODE = '23514', CONSTRAINT = 'ScheduleSlot_overlap_check';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "ScheduleSlot_overlap_check"
AFTER INSERT OR UPDATE OF "classId", "weekday", "startMinute", "endMinute" ON "ScheduleSlot"
FOR EACH ROW EXECUTE FUNCTION "checkScheduleSlotOverlap"();

CREATE TABLE "Enrollment" (
  "id" UUID NOT NULL,
  "classId" UUID NOT NULL,
  "studentId" UUID NOT NULL,
  "joinedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "withdrawnAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "Enrollment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Enrollment_withdrawnAt_check" CHECK ("withdrawnAt" IS NULL OR "withdrawnAt" >= "joinedAt"),
  CONSTRAINT "Enrollment_classId_fkey" FOREIGN KEY ("classId") REFERENCES "CourseClass" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "Enrollment_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "Enrollment_classId_studentId_key" ON "Enrollment" ("classId", "studentId");
CREATE UNIQUE INDEX "Enrollment_id_classId_key" ON "Enrollment" ("id", "classId");
CREATE INDEX "Enrollment_studentId_withdrawnAt_idx" ON "Enrollment" ("studentId", "withdrawnAt");
CREATE INDEX "Enrollment_classId_withdrawnAt_idx" ON "Enrollment" ("classId", "withdrawnAt");

CREATE TABLE "ClassSession" (
  "id" UUID NOT NULL,
  "classId" UUID NOT NULL,
  "date" DATE NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "ClassSession_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ClassSession_version_check" CHECK ("version" >= 0),
  CONSTRAINT "ClassSession_classId_fkey" FOREIGN KEY ("classId") REFERENCES "CourseClass" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "ClassSession_classId_date_key" ON "ClassSession" ("classId", "date");
CREATE UNIQUE INDEX "ClassSession_id_classId_key" ON "ClassSession" ("id", "classId");

CREATE TABLE "Attendance" (
  "id" UUID NOT NULL,
  "classId" UUID NOT NULL,
  "sessionId" UUID NOT NULL,
  "enrollmentId" UUID NOT NULL,
  "status" "AttendanceStatus" NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "Attendance_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Attendance_sessionId_classId_fkey" FOREIGN KEY ("sessionId", "classId") REFERENCES "ClassSession" ("id", "classId") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "Attendance_enrollmentId_classId_fkey" FOREIGN KEY ("enrollmentId", "classId") REFERENCES "Enrollment" ("id", "classId") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "GradeComponent" (
  "id" UUID NOT NULL,
  "classId" UUID NOT NULL,
  "name" TEXT NOT NULL,
  "weight" DECIMAL(5,2) NOT NULL,
  "position" INTEGER NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "GradeComponent_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "GradeComponent_weight_check" CHECK ("weight" > 0 AND "weight" <= 100),
  CONSTRAINT "GradeComponent_position_check" CHECK ("position" >= 0),
  CONSTRAINT "GradeComponent_classId_fkey" FOREIGN KEY ("classId") REFERENCES "CourseClass" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "GradeComponent_id_classId_key" ON "GradeComponent" ("id", "classId");
CREATE INDEX "GradeComponent_classId_position_idx" ON "GradeComponent" ("classId", "position");

CREATE TABLE "Score" (
  "id" UUID NOT NULL,
  "classId" UUID NOT NULL,
  "enrollmentId" UUID NOT NULL,
  "componentId" UUID NOT NULL,
  "value" DECIMAL(4,2) NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "Score_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Score_value_check" CHECK ("value" BETWEEN 0 AND 10),
  CONSTRAINT "Score_enrollmentId_classId_fkey" FOREIGN KEY ("enrollmentId", "classId") REFERENCES "Enrollment" ("id", "classId") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "Score_componentId_classId_fkey" FOREIGN KEY ("componentId", "classId") REFERENCES "GradeComponent" ("id", "classId") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "Publication" (
  "id" UUID NOT NULL,
  "classId" UUID NOT NULL,
  "version" INTEGER NOT NULL,
  "publisherId" UUID NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Publication_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Publication_version_check" CHECK ("version" >= 0),
  CONSTRAINT "Publication_classId_fkey" FOREIGN KEY ("classId") REFERENCES "CourseClass" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "Publication_publisherId_fkey" FOREIGN KEY ("publisherId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "Publication_classId_version_key" ON "Publication" ("classId", "version");
CREATE UNIQUE INDEX "Publication_id_classId_key" ON "Publication" ("id", "classId");
CREATE INDEX "Publication_publisherId_idx" ON "Publication" ("publisherId");

CREATE TABLE "PublicationResult" (
  "id" UUID NOT NULL,
  "classId" UUID NOT NULL,
  "publicationId" UUID NOT NULL,
  "enrollmentId" UUID NOT NULL,
  "details" JSONB NOT NULL,
  "finalScore" DECIMAL(3,1),
  "passed" BOOLEAN,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PublicationResult_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PublicationResult_details_check" CHECK (jsonb_typeof("details") = 'array'),
  CONSTRAINT "PublicationResult_outcome_check" CHECK (
    ("finalScore" IS NULL AND "passed" IS NULL)
    OR ("finalScore" IS NOT NULL AND "passed" IS NOT NULL
      AND "finalScore" BETWEEN 0 AND 10 AND "passed" = ("finalScore" >= 5.0))
  ),
  CONSTRAINT "PublicationResult_publicationId_classId_fkey" FOREIGN KEY ("publicationId", "classId") REFERENCES "Publication" ("id", "classId") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "PublicationResult_enrollmentId_classId_fkey" FOREIGN KEY ("enrollmentId", "classId") REFERENCES "Enrollment" ("id", "classId") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "Notification" (
  "id" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "resultId" UUID NOT NULL,
  "readAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Notification_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "Notification_resultId_fkey" FOREIGN KEY ("resultId") REFERENCES "PublicationResult" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "User_code_key" ON "User" ("code");
CREATE UNIQUE INDEX "User_email_key" ON "User" ("email");
CREATE INDEX "User_role_locked_idx" ON "User" ("role", "locked");
CREATE INDEX "Session_userId_revokedAt_idx" ON "Session" ("userId", "revokedAt");
CREATE INDEX "Session_expiresAt_idx" ON "Session" ("expiresAt");
CREATE UNIQUE INDEX "CourseClass_code_key" ON "CourseClass" ("code");
CREATE INDEX "CourseClass_teacherId_academicYear_semester_idx" ON "CourseClass" ("teacherId", "academicYear", "semester");
CREATE INDEX "CourseClass_academicYear_semester_isOpen_idx" ON "CourseClass" ("academicYear", "semester", "isOpen");
CREATE UNIQUE INDEX "Attendance_sessionId_enrollmentId_key" ON "Attendance" ("sessionId", "enrollmentId");
CREATE INDEX "Attendance_enrollmentId_classId_idx" ON "Attendance" ("enrollmentId", "classId");
CREATE UNIQUE INDEX "Score_enrollmentId_componentId_key" ON "Score" ("enrollmentId", "componentId");
CREATE INDEX "Score_componentId_classId_idx" ON "Score" ("componentId", "classId");
CREATE UNIQUE INDEX "PublicationResult_publicationId_enrollmentId_key" ON "PublicationResult" ("publicationId", "enrollmentId");
CREATE INDEX "PublicationResult_enrollmentId_createdAt_idx" ON "PublicationResult" ("enrollmentId", "createdAt");
CREATE UNIQUE INDEX "Notification_resultId_key" ON "Notification" ("resultId");
CREATE INDEX "Notification_userId_readAt_createdAt_idx" ON "Notification" ("userId", "readAt", "createdAt");

COMMIT;
