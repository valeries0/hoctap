ALTER TABLE "CourseClass" ADD COLUMN "scheduledAt" TIMESTAMPTZ(3);
CREATE INDEX "CourseClass_scheduledAt_idx" ON "CourseClass" ("scheduledAt");
-- Lịch gắn với đúng phiên bản và người phụ trách khi đặt lịch.
CREATE FUNCTION cancel_outdated_release() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW."scheduledAt" := NULL;
  RETURN NEW;
END;
$$;
CREATE TRIGGER cancel_outdated_release BEFORE UPDATE ON "CourseClass"
FOR EACH ROW WHEN (OLD."teacherId" IS DISTINCT FROM NEW."teacherId"
  OR OLD."gradeVersion" IS DISTINCT FROM NEW."gradeVersion"
  OR OLD."publishedVersion" IS DISTINCT FROM NEW."publishedVersion")
EXECUTE FUNCTION cancel_outdated_release();
