-- RedefineTables
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_AnalyticsEvent" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "eventType" TEXT NOT NULL,
    "actorId" INTEGER,
    "pairId" TEXT,
    "sessionId" TEXT,
    "source" TEXT NOT NULL DEFAULT 'server',
    "actorLocalDate" TEXT,
    "idempotencyKey" TEXT,
    "meta" TEXT,
    "ts" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_AnalyticsEvent" ("actorId", "eventType", "id", "meta", "pairId", "sessionId", "ts") SELECT "actorId", "eventType", "id", "meta", "pairId", "sessionId", "ts" FROM "AnalyticsEvent";
DROP TABLE "AnalyticsEvent";
ALTER TABLE "new_AnalyticsEvent" RENAME TO "AnalyticsEvent";
CREATE UNIQUE INDEX "AnalyticsEvent_idempotencyKey_key" ON "AnalyticsEvent"("idempotencyKey");
CREATE INDEX "AnalyticsEvent_eventType_idx" ON "AnalyticsEvent"("eventType");
CREATE INDEX "AnalyticsEvent_pairId_idx" ON "AnalyticsEvent"("pairId");
CREATE INDEX "AnalyticsEvent_sessionId_idx" ON "AnalyticsEvent"("sessionId");
CREATE INDEX "AnalyticsEvent_actorId_actorLocalDate_idx" ON "AnalyticsEvent"("actorId", "actorLocalDate");
PRAGMA foreign_key_check;
PRAGMA foreign_keys=ON;
