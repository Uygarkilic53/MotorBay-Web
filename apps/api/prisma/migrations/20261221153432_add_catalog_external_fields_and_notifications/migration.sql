-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('LISTING_SUBMITTED', 'LISTING_APPROVED', 'LISTING_REJECTED', 'LISTING_DELETED');

-- AlterTable
ALTER TABLE "brands" ADD COLUMN     "external_id" TEXT,
ADD COLUMN     "external_source" TEXT;

-- AlterTable
ALTER TABLE "models" ADD COLUMN     "external_id" TEXT,
ADD COLUMN     "external_source" TEXT;

-- AlterTable
ALTER TABLE "trims" ADD COLUMN     "default_body_type" "BodyType",
ADD COLUMN     "default_fuel_type" "FuelType",
ADD COLUMN     "default_transmission" "Transmission",
ADD COLUMN     "external_id" TEXT,
ADD COLUMN     "external_source" TEXT,
ADD COLUMN     "year_from" INTEGER,
ADD COLUMN     "year_to" INTEGER;

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "type" "NotificationType" NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "action_url" TEXT,
    "metadata" JSONB,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "notifications_user_id_is_read_created_at_idx" ON "notifications"("user_id", "is_read", "created_at" DESC);

-- CreateIndex
CREATE INDEX "notifications_user_id_created_at_idx" ON "notifications"("user_id", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "brands_external_source_external_id_key" ON "brands"("external_source", "external_id");

-- CreateIndex
CREATE UNIQUE INDEX "models_brand_id_external_source_external_id_key" ON "models"("brand_id", "external_source", "external_id");

-- CreateIndex
CREATE UNIQUE INDEX "trims_model_id_external_source_external_id_key" ON "trims"("model_id", "external_source", "external_id");

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

