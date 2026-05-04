-- SQLite: 共同完成菜品计数，用于「这次听我的」卡每 10 道发放规则
ALTER TABLE "PairRelation" ADD COLUMN "pairCoopDishCount" INTEGER NOT NULL DEFAULT 0;
