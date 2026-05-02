-- AlterTable
ALTER TABLE "CookingSession" ADD COLUMN "cookInviteExpiresAt" DATETIME;
ALTER TABLE "CookingSession" ADD COLUMN "cookInviteInitiatorId" INTEGER;
ALTER TABLE "CookingSession" ADD COLUMN "cookInviteNoResponse" INTEGER NOT NULL DEFAULT 0;
