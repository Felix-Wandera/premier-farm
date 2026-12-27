-- CreateEnum: DeathCategory (idempotent)
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'DeathCategory') THEN
        CREATE TYPE "DeathCategory" AS ENUM (
            'DISEASE',
            'INJURY',
            'BIRTH_COMPLICATION',
            'OLD_AGE',
            'PREDATOR_OR_THEFT',
            'CULLED_OR_SLAUGHTER',
            'UNKNOWN'
        );
    END IF;
END $$;

-- CreateEnum: BreedingOutcome (idempotent)
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'BreedingOutcome') THEN
        CREATE TYPE "BreedingOutcome" AS ENUM (
            'OPEN',
            'COMPLETED',
            'ANIMAL_DECEASED',
            'ANIMAL_SOLD',
            'CANCELLED'
        );
    END IF;
END $$;

-- AlterTable: Animal mortality categorization and optional estimated asset loss
ALTER TABLE "Animal" ADD COLUMN IF NOT EXISTS "deathCategory" "DeathCategory";
ALTER TABLE "Animal" ADD COLUMN IF NOT EXISTS "estimatedLossValue" DOUBLE PRECISION;

-- AlterTable: BreedingEvent outcome tracking (replaces soft-delete on animal departure)
ALTER TABLE "BreedingEvent" ADD COLUMN IF NOT EXISTS "outcome" "BreedingOutcome" NOT NULL DEFAULT 'OPEN';
ALTER TABLE "BreedingEvent" ADD COLUMN IF NOT EXISTS "closedAt" TIMESTAMP(3);

-- Backfill: Mark already-completed breeding events (actualDate IS NOT NULL) as COMPLETED
UPDATE "BreedingEvent"
SET "outcome" = 'COMPLETED', "closedAt" = COALESCE("closedAt", "actualDate")
WHERE "actualDate" IS NOT NULL AND "outcome" = 'OPEN';
