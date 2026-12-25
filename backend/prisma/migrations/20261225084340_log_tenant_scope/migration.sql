-- AlterTable
ALTER TABLE "ErrorLog" ADD COLUMN     "companyId" TEXT;

-- AlterTable
ALTER TABLE "SlowQueryLog" ADD COLUMN     "companyId" TEXT;

-- CreateIndex
CREATE INDEX "ErrorLog_companyId_at_idx" ON "ErrorLog"("companyId", "at");

-- CreateIndex
CREATE INDEX "SlowQueryLog_companyId_at_idx" ON "SlowQueryLog"("companyId", "at");
