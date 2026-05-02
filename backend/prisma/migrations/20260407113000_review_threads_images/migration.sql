-- Add thread + image + like support for reviews
ALTER TABLE "Review" ADD COLUMN "parentId" INTEGER;
ALTER TABLE "Review" ADD COLUMN "images" TEXT;
ALTER TABLE "Review" ADD COLUMN "likes" INTEGER NOT NULL DEFAULT 0;

CREATE INDEX "Review_parentId_idx" ON "Review"("parentId");

PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Review" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "userId" INTEGER NOT NULL,
    "recipeId" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "comment" TEXT,
    "parentId" INTEGER,
    "images" TEXT,
    "likes" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Review_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Review_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Review" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Review" ("id","userId","recipeId","rating","comment","parentId","images","likes","createdAt","updatedAt")
SELECT "id","userId","recipeId","rating","comment","parentId","images","likes","createdAt","updatedAt" FROM "Review";
DROP TABLE "Review";
ALTER TABLE "new_Review" RENAME TO "Review";
CREATE INDEX "Review_recipeId_idx" ON "Review"("recipeId");
CREATE INDEX "Review_userId_idx" ON "Review"("userId");
CREATE INDEX "Review_parentId_idx" ON "Review"("parentId");
PRAGMA foreign_keys=ON;
