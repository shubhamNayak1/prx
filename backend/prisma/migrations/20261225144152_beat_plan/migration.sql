-- CreateEnum
CREATE TYPE "BeatPlanStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "BeatPlan" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "monthStart" DATE NOT NULL,
    "status" "BeatPlanStatus" NOT NULL DEFAULT 'DRAFT',
    "approvedBy" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BeatPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BeatPlanEntry" (
    "id" TEXT NOT NULL,
    "beatPlanId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "plannedDates" DATE[],
    "notes" TEXT,

    CONSTRAINT "BeatPlanEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BeatPlan_userId_monthStart_idx" ON "BeatPlan"("userId", "monthStart");

-- CreateIndex
CREATE UNIQUE INDEX "BeatPlan_userId_monthStart_key" ON "BeatPlan"("userId", "monthStart");

-- CreateIndex
CREATE INDEX "BeatPlanEntry_clientId_idx" ON "BeatPlanEntry"("clientId");

-- CreateIndex
CREATE INDEX "BeatPlanEntry_beatPlanId_idx" ON "BeatPlanEntry"("beatPlanId");

-- AddForeignKey
ALTER TABLE "BeatPlan" ADD CONSTRAINT "BeatPlan_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BeatPlanEntry" ADD CONSTRAINT "BeatPlanEntry_beatPlanId_fkey" FOREIGN KEY ("beatPlanId") REFERENCES "BeatPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BeatPlanEntry" ADD CONSTRAINT "BeatPlanEntry_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
