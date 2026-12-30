-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationType" ADD VALUE 'LISTING_CANCELLED';
ALTER TYPE "NotificationType" ADD VALUE 'LISTING_EXPIRED';
ALTER TYPE "NotificationType" ADD VALUE 'LISTING_BOOST_EXPIRED';
ALTER TYPE "NotificationType" ADD VALUE 'LISTING_BOOSTED';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "PaymentType" ADD VALUE 'LISTING_PUBLISH';
ALTER TYPE "PaymentType" ADD VALUE 'LISTING_PUBLISH_AND_BOOST';

-- AlterTable
ALTER TABLE "listings" ADD COLUMN     "active_submission_payment_id" UUID,
ADD COLUMN     "expires_at" TIMESTAMP(3),
ADD COLUMN     "pending_featured_boost" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "published_at" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "payments" ADD COLUMN     "refunded_at" TIMESTAMP(3),
ADD COLUMN     "stripe_payment_intent_ref" TEXT,
ADD COLUMN     "stripe_refund_id" TEXT;

-- CreateIndex
CREATE INDEX "listings_status_expires_at_idx" ON "listings"("status", "expires_at");

-- CreateIndex
CREATE INDEX "listings_is_featured_featured_until_idx" ON "listings"("is_featured", "featured_until");

-- Backfill existing published listings with a 14-day expiration window
UPDATE "listings"
SET "published_at" = COALESCE("published_at", "updated_at", NOW()),
    "expires_at" = NOW() + INTERVAL '14 days'
WHERE "status" = 'PUBLISHED' AND "expires_at" IS NULL;
