ALTER TABLE "User" ADD COLUMN "resetHash" TEXT,
  ADD COLUMN "resetExpiresAt" TIMESTAMPTZ(3),
  ADD CONSTRAINT "reset_complete" CHECK (("resetHash" IS NULL) = ("resetExpiresAt" IS NULL));
CREATE UNIQUE INDEX "User_resetHash_key" ON "User"("resetHash");
