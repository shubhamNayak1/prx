-- CreateEnum
CREATE TYPE "LeaveType" AS ENUM ('CASUAL', 'SICK', 'EARNED', 'COMP_OFF', 'LOP');

-- CreateEnum
CREATE TYPE "LeaveStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');

-- CreateTable
CREATE TABLE "LeaveRequest" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "LeaveType" NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "halfDay" BOOLEAN NOT NULL DEFAULT false,
    "totalDays" DOUBLE PRECISION NOT NULL,
    "reason" TEXT,
    "status" "LeaveStatus" NOT NULL DEFAULT 'PENDING',
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "decisionNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LeaveRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LeaveQuota" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "type" "LeaveType" NOT NULL,
    "days" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "LeaveQuota_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Holiday" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "name" TEXT NOT NULL,
    "isOptional" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Holiday_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LeaveRequest_companyId_status_startDate_idx" ON "LeaveRequest"("companyId", "status", "startDate");

-- CreateIndex
CREATE INDEX "LeaveRequest_userId_startDate_idx" ON "LeaveRequest"("userId", "startDate");

-- CreateIndex
CREATE UNIQUE INDEX "LeaveQuota_companyId_year_type_key" ON "LeaveQuota"("companyId", "year", "type");

-- CreateIndex
CREATE INDEX "Holiday_companyId_date_idx" ON "Holiday"("companyId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "Holiday_companyId_date_key" ON "Holiday"("companyId", "date");

-- AddForeignKey
ALTER TABLE "LeaveRequest" ADD CONSTRAINT "LeaveRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeaveRequest" ADD CONSTRAINT "LeaveRequest_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ─────────────────────── Default quotas + 2027 India holidays (backfill) ───────────────────────
-- Every existing tenant gets a sensible default leave quota and the
-- Gazetted Holidays (central govt) for 2027. Admins can tweak either
-- freely from the /settings page.

-- Default 2027 quotas per tenant.
INSERT INTO "LeaveQuota" ("id", "companyId", "year", "type", "days")
SELECT md5(random()::text), c.id, 2027, 'CASUAL', 12 FROM "Company" c
ON CONFLICT ("companyId", "year", "type") DO NOTHING;
INSERT INTO "LeaveQuota" ("id", "companyId", "year", "type", "days")
SELECT md5(random()::text), c.id, 2027, 'SICK', 10 FROM "Company" c
ON CONFLICT ("companyId", "year", "type") DO NOTHING;
INSERT INTO "LeaveQuota" ("id", "companyId", "year", "type", "days")
SELECT md5(random()::text), c.id, 2027, 'EARNED', 15 FROM "Company" c
ON CONFLICT ("companyId", "year", "type") DO NOTHING;
INSERT INTO "LeaveQuota" ("id", "companyId", "year", "type", "days")
SELECT md5(random()::text), c.id, 2027, 'COMP_OFF', 0 FROM "Company" c
ON CONFLICT ("companyId", "year", "type") DO NOTHING;
INSERT INTO "LeaveQuota" ("id", "companyId", "year", "type", "days")
SELECT md5(random()::text), c.id, 2027, 'LOP', 0 FROM "Company" c
ON CONFLICT ("companyId", "year", "type") DO NOTHING;

-- 2027 Indian national/gazetted holidays (dates confirmed per Govt of India calendar).
-- Admin can prune state-specific ones they do not observe.
DO $$
DECLARE
  h_date DATE;
  h_name TEXT;
  rec RECORD;
BEGIN
  FOR rec IN
    SELECT * FROM (VALUES
      ('2027-01-26'::DATE, 'Republic Day'),
      ('2027-03-02'::DATE, 'Holi'),
      ('2027-03-19'::DATE, 'Good Friday'),
      ('2027-04-14'::DATE, 'Ambedkar Jayanti'),
      ('2027-05-01'::DATE, 'Labour Day'),
      ('2027-05-20'::DATE, 'Eid al-Fitr'),
      ('2027-07-28'::DATE, 'Eid al-Adha'),
      ('2027-08-15'::DATE, 'Independence Day'),
      ('2027-08-25'::DATE, 'Raksha Bandhan'),
      ('2027-09-03'::DATE, 'Janmashtami'),
      ('2027-10-02'::DATE, 'Gandhi Jayanti'),
      ('2027-10-08'::DATE, 'Dussehra'),
      ('2027-10-29'::DATE, 'Diwali'),
      ('2027-11-15'::DATE, 'Guru Nanak Jayanti'),
      ('2027-12-25'::DATE, 'Christmas Day')
    ) AS t(d, n)
  LOOP
    h_date := rec.d;
    h_name := rec.n;
    INSERT INTO "Holiday" ("id", "companyId", "date", "name", "isOptional")
    SELECT md5(random()::text || c.id || h_date::text), c.id, h_date, h_name, false
    FROM "Company" c
    ON CONFLICT ("companyId", "date") DO NOTHING;
  END LOOP;
END $$;
