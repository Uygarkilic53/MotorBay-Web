-- CreateEnum
CREATE TYPE "DealerVerificationStatus" AS ENUM ('PENDING', 'VERIFIED', 'REJECTED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationType" ADD VALUE 'DEALER_APPROVED';
ALTER TYPE "NotificationType" ADD VALUE 'DEALER_REJECTED';
ALTER TYPE "NotificationType" ADD VALUE 'DEALER_VERIFICATION_REVOKED';

-- AlterTable
ALTER TABLE "dealer_profiles" ADD COLUMN     "rejection_reason" TEXT,
ADD COLUMN     "verification_status" "DealerVerificationStatus" NOT NULL DEFAULT 'PENDING';

-- CreateIndex
CREATE INDEX "dealer_profiles_verification_status_idx" ON "dealer_profiles"("verification_status");

-- Backfill existing dealer verification statuses
UPDATE "dealer_profiles"
SET "verification_status" = CASE
  WHEN "is_verified" = true THEN 'VERIFIED'::"DealerVerificationStatus"
  ELSE 'PENDING'::"DealerVerificationStatus"
END;

-- Demote any currently unverified DEALER users back to INDIVIDUAL
UPDATE "users"
SET "role" = 'INDIVIDUAL'::"UserRole"
WHERE "role" = 'DEALER'::"UserRole"
  AND "id" IN (
    SELECT "user_id" FROM "dealer_profiles" WHERE "is_verified" = false
  );
