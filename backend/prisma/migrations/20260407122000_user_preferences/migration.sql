-- Add preference fields on user profile
ALTER TABLE "User" ADD COLUMN "spiceLevel" INTEGER NOT NULL DEFAULT 2;
ALTER TABLE "User" ADD COLUMN "isVegetarian" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "User" ADD COLUMN "allergens" TEXT;
