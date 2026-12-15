ALTER TABLE "ClassSession" ADD COLUMN "qrHash" TEXT,
  ADD COLUMN "qrExpiresAt" TIMESTAMPTZ(3),
  ADD COLUMN "qrTeacherId" UUID;
CREATE UNIQUE INDEX "ClassSession_qrHash_key" ON "ClassSession"("qrHash");
