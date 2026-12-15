BEGIN;
CREATE TABLE "_TeachingDepartments" (
  "A" UUID NOT NULL REFERENCES "Department"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "B" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "_TeachingDepartments_AB_pkey" PRIMARY KEY ("A", "B")
);
CREATE INDEX "_TeachingDepartments_B_index" ON "_TeachingDepartments"("B");

INSERT INTO "_TeachingDepartments" ("A", "B")
SELECT "departmentId", "id" FROM "User" WHERE "departmentId" IS NOT NULL;

ALTER TABLE "User" DROP CONSTRAINT "User_academic_role", DROP COLUMN "departmentId";
ALTER TABLE "User" ADD CONSTRAINT "User_academic_role" CHECK (
  ("role" = 'STUDENT' OR ("majorId" IS NULL AND "homeroomId" IS NULL)) AND
  ("role" = 'TEACHER' OR "facultyId" IS NULL) AND
  ("homeroomId" IS NULL OR "majorId" IS NOT NULL)
);
COMMIT;
