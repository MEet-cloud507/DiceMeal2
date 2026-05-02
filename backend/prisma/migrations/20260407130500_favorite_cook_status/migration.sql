-- Add private per-favorite cook status for each user
ALTER TABLE "Favorite" ADD COLUMN "cookStatus" TEXT NOT NULL DEFAULT 'none';
