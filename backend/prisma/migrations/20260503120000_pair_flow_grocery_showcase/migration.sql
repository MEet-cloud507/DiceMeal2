-- 双人做菜流程：采购清单、备菜→做菜交接、展示阶段亲密度
ALTER TABLE "CookingSession" ADD COLUMN "pairShoppingList" TEXT;
ALTER TABLE "CookingSession" ADD COLUMN "pairGrocerySkipped" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "CookingSession" ADD COLUMN "pairGroceryDone" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "CookingSession" ADD COLUMN "pairPrepCookHandoff" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "CookingSession" ADD COLUMN "pairInShowcase" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "CookingSession" ADD COLUMN "pairShowcaseIntimacyDone" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "CookingSession" ADD COLUMN "pairShowcaseComment" TEXT;
ALTER TABLE "CookingSession" ADD COLUMN "pairShowcasePhotoUrl" TEXT;

-- 已有会话：视为已完成采购（保持旧行为），未进展示
UPDATE "CookingSession" SET "pairGroceryDone" = 1, "pairShoppingList" = '[]' WHERE "pairShoppingList" IS NULL;
