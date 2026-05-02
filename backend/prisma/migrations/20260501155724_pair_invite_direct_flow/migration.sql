-- RedefineTables
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_PairInvite" (
    "inviteCode" TEXT NOT NULL PRIMARY KEY,
    "inviterId" INTEGER NOT NULL,
    "inviteeId" INTEGER,
    "relationType" TEXT,
    "remark" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "respondedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_PairInvite" ("createdAt", "inviteCode", "inviterId") SELECT "createdAt", "inviteCode", "inviterId" FROM "PairInvite";
DROP TABLE "PairInvite";
ALTER TABLE "new_PairInvite" RENAME TO "PairInvite";
CREATE INDEX "PairInvite_inviteeId_status_idx" ON "PairInvite"("inviteeId", "status");
CREATE INDEX "PairInvite_inviterId_status_idx" ON "PairInvite"("inviterId", "status");
PRAGMA foreign_key_check;
PRAGMA foreign_keys=ON;
