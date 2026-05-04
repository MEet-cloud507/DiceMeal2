-- 双人「不想自己做」外卖菜名多选匹配
ALTER TABLE "PairRelation" ADD COLUMN "takeoutMatchPicksA" TEXT;
ALTER TABLE "PairRelation" ADD COLUMN "takeoutMatchPicksB" TEXT;
ALTER TABLE "PairRelation" ADD COLUMN "takeoutMatchConfirmedA" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "PairRelation" ADD COLUMN "takeoutMatchConfirmedB" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "PairRelation" ADD COLUMN "takeoutMatchResultJson" TEXT;
