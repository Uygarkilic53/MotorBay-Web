-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationType" ADD VALUE 'SUBSCRIPTION_RENEWAL_REMINDER';
ALTER TYPE "NotificationType" ADD VALUE 'SUBSCRIPTION_RENEWED';
ALTER TYPE "NotificationType" ADD VALUE 'SUBSCRIPTION_CANCELLED';
ALTER TYPE "NotificationType" ADD VALUE 'SUBSCRIPTION_PAYMENT_FAILED';
ALTER TYPE "NotificationType" ADD VALUE 'SUBSCRIPTION_EXPIRED';

-- AlterEnum
ALTER TYPE "PaymentType" ADD VALUE 'INDIVIDUAL_SUBSCRIPTION';

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "stripe_customer_id" TEXT,
ADD COLUMN     "stripe_subscription_id" TEXT,
ADD COLUMN     "subscription_cancel_at_period_end" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "subscription_ends_at" TIMESTAMP(3),
ADD COLUMN     "subscription_reminder_sent_for" TIMESTAMP(3),
ADD COLUMN     "subscription_status" "SubscriptionStatus" NOT NULL DEFAULT 'NONE';

-- CreateIndex
CREATE UNIQUE INDEX "users_stripe_customer_id_key" ON "users"("stripe_customer_id");

-- CreateIndex
CREATE UNIQUE INDEX "users_stripe_subscription_id_key" ON "users"("stripe_subscription_id");

-- CreateIndex
CREATE INDEX "users_subscription_status_subscription_ends_at_idx" ON "users"("subscription_status", "subscription_ends_at");

-- Backfill existing dealer subscription fields onto users for unified subscription lifecycle
UPDATE "users" u
SET "stripe_customer_id" = dp."stripe_customer_id",
    "subscription_status" = dp."subscription_status",
    "subscription_ends_at" = dp."subscription_ends_at"
FROM "dealer_profiles" dp
WHERE dp."user_id" = u."id"
  AND (dp."stripe_customer_id" IS NOT NULL OR dp."subscription_status" <> 'NONE');
