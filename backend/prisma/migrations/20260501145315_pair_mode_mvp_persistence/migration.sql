-- CreateTable
CREATE TABLE "PairInvite" (
    "inviteCode" TEXT NOT NULL PRIMARY KEY,
    "inviterId" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "PairRelation" (
    "pairId" TEXT NOT NULL PRIMARY KEY,
    "userAId" INTEGER NOT NULL,
    "userBId" INTEGER NOT NULL,
    "relationType" TEXT NOT NULL,
    "customRelationType" TEXT,
    "intimacyExp" INTEGER NOT NULL DEFAULT 0,
    "intimacyLevel" INTEGER NOT NULL DEFAULT 1,
    "listenToMeCardCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "DishPreferenceBlacklist" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "userId" INTEGER NOT NULL,
    "dishId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "DishSwipe" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "pairId" TEXT NOT NULL,
    "dishId" TEXT NOT NULL,
    "actorId" INTEGER NOT NULL,
    "action" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "CookingSession" (
    "sessionId" TEXT NOT NULL PRIMARY KEY,
    "pairId" TEXT NOT NULL,
    "dishId" TEXT NOT NULL,
    "dishName" TEXT,
    "status" TEXT NOT NULL,
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" DATETIME,
    "currentStepNo" INTEGER NOT NULL DEFAULT 1,
    "lastRemindAtA" DATETIME,
    "lastRemindAtB" DATETIME,
    "remindVersion" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "SessionStepProgress" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "sessionId" TEXT NOT NULL,
    "stepNo" INTEGER NOT NULL,
    "stepName" TEXT NOT NULL,
    "aDone" BOOLEAN NOT NULL DEFAULT false,
    "bDone" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "InteractionEvent" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "sessionId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "actorId" INTEGER NOT NULL,
    "message" TEXT,
    "meta" TEXT,
    "ts" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "CookingRecord" (
    "recordId" TEXT NOT NULL PRIMARY KEY,
    "sessionId" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "photoUrl" TEXT,
    "dishId" TEXT,
    "dishName" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE UNIQUE INDEX "PairRelation_userAId_key" ON "PairRelation"("userAId");

-- CreateIndex
CREATE UNIQUE INDEX "PairRelation_userBId_key" ON "PairRelation"("userBId");

-- CreateIndex
CREATE INDEX "DishPreferenceBlacklist_dishId_idx" ON "DishPreferenceBlacklist"("dishId");

-- CreateIndex
CREATE UNIQUE INDEX "DishPreferenceBlacklist_userId_dishId_key" ON "DishPreferenceBlacklist"("userId", "dishId");

-- CreateIndex
CREATE INDEX "DishSwipe_pairId_dishId_idx" ON "DishSwipe"("pairId", "dishId");

-- CreateIndex
CREATE UNIQUE INDEX "DishSwipe_pairId_dishId_actorId_key" ON "DishSwipe"("pairId", "dishId", "actorId");

-- CreateIndex
CREATE INDEX "CookingSession_pairId_idx" ON "CookingSession"("pairId");

-- CreateIndex
CREATE INDEX "SessionStepProgress_sessionId_idx" ON "SessionStepProgress"("sessionId");

-- CreateIndex
CREATE UNIQUE INDEX "SessionStepProgress_sessionId_stepNo_key" ON "SessionStepProgress"("sessionId", "stepNo");

-- CreateIndex
CREATE INDEX "InteractionEvent_sessionId_idx" ON "InteractionEvent"("sessionId");

-- CreateIndex
CREATE INDEX "InteractionEvent_eventType_idx" ON "InteractionEvent"("eventType");

-- CreateIndex
CREATE UNIQUE INDEX "CookingRecord_sessionId_key" ON "CookingRecord"("sessionId");
