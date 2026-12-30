-- CreateEnum
CREATE TYPE "LanguagePreference" AS ENUM ('EN', 'TR');

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "language_preference" "LanguagePreference" NOT NULL DEFAULT 'EN';
