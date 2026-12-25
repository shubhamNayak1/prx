-- CreateEnum
CREATE TYPE "ClientSegment" AS ENUM ('CORE', 'SUPPORT', 'PROSPECT');

-- AlterTable
ALTER TABLE "Client" ADD COLUMN     "callFrequency" INTEGER,
ADD COLUMN     "grade" TEXT,
ADD COLUMN     "segment" "ClientSegment";

-- CreateIndex
CREATE INDEX "Client_companyId_segment_idx" ON "Client"("companyId", "segment");

-- CreateIndex
CREATE INDEX "Client_companyId_grade_idx" ON "Client"("companyId", "grade");
