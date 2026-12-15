CREATE TABLE "LearningPost" (
  "id" UUID PRIMARY KEY,
  "title" TEXT NOT NULL,
  "message" TEXT,
  "url" TEXT,
  "fileName" TEXT,
  "fileSize" INTEGER,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "authorId" UUID NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "classId" UUID REFERENCES "CourseClass"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "homeroomId" UUID REFERENCES "Homeroom"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CHECK (("homeroomId" IS NULL AND ("fileName" IS NOT NULL OR "url" IS NOT NULL))
      OR ("homeroomId" IS NOT NULL AND "classId" IS NULL AND "message" IS NOT NULL AND "url" IS NULL)),
  CHECK (("fileName" IS NULL) = ("fileSize" IS NULL)),
  CHECK ("fileSize" > 0 AND "fileSize" < CASE WHEN "homeroomId" IS NULL THEN 52428800 ELSE 10485760 END)
);
CREATE INDEX "LearningPost_classId_createdAt_idx" ON "LearningPost"("classId","createdAt");
CREATE INDEX "LearningPost_homeroomId_createdAt_idx" ON "LearningPost"("homeroomId","createdAt");

CREATE TABLE "LearningChunk" (
  "postId" UUID NOT NULL REFERENCES "LearningPost"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "position" INTEGER NOT NULL,
  "data" BYTEA NOT NULL,
  PRIMARY KEY ("postId","position")
);

CREATE TABLE "LearningNotice" (
  "id" UUID PRIMARY KEY,
  "userId" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "postId" UUID NOT NULL REFERENCES "LearningPost"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "readAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "LearningNotice_userId_postId_key" ON "LearningNotice"("userId","postId");
CREATE INDEX "LearningNotice_userId_readAt_idx" ON "LearningNotice"("userId","readAt");
