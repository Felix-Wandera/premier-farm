-- AlterTable: Add milk & cow tier benchmark targets to Tenant
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "weeklyMilkTarget" DOUBLE PRECISION NOT NULL DEFAULT 1000;
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "eliteCowWeeklyTarget" DOUBLE PRECISION NOT NULL DEFAULT 100;
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "midCowWeeklyTarget" DOUBLE PRECISION NOT NULL DEFAULT 50;
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "criticalCowWeeklyFloor" DOUBLE PRECISION NOT NULL DEFAULT 10;

-- AlterTable: Add spillage flag and session notes to MilkLog
ALTER TABLE "MilkLog" ADD COLUMN IF NOT EXISTS "isSpillage" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "MilkLog" ADD COLUMN IF NOT EXISTS "notes" TEXT;

-- CreateTable: ManagementReportNote for persisted period observations & caretaker recommendations
CREATE TABLE IF NOT EXISTS "ManagementReportNote" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "cadence" TEXT NOT NULL,
    "periodStart" DATE NOT NULL,
    "periodEnd" DATE NOT NULL,
    "observations" TEXT,
    "recommendations" TEXT,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ManagementReportNote_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ManagementReportNote_tenantId_idx" ON "ManagementReportNote"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "ManagementReportNote_tenantId_cadence_periodStart_periodEnd_key"
    ON "ManagementReportNote"("tenantId", "cadence", "periodStart", "periodEnd");

-- AddForeignKey (idempotent DO block)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'ManagementReportNote_tenantId_fkey'
    ) THEN
        ALTER TABLE "ManagementReportNote"
            ADD CONSTRAINT "ManagementReportNote_tenantId_fkey"
            FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id")
            ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'ManagementReportNote_updatedById_fkey'
    ) THEN
        ALTER TABLE "ManagementReportNote"
            ADD CONSTRAINT "ManagementReportNote_updatedById_fkey"
            FOREIGN KEY ("updatedById") REFERENCES "User"("id")
            ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;
