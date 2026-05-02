const { randomUUID } = require('crypto');
const { buildPlan } = require('./planner');
const { getUserMemory, updateUserMemory } = require('./memoryStore');
const { getUserProfile, getFavoriteSignals, getReviewSignals } = require('./tools');

function summarizeSignals(signals, strategy) {
  const summary = [];
  const topCategories = signals?.favorites?.topCategories || [];
  if (topCategories.length > 0) {
    summary.push(`你最近偏好的菜系/分类：${topCategories.map((c) => c.name).join('、')}`);
  }
  if ((signals?.reviews?.averageRatingGiven || 0) > 0) {
    summary.push(`你的历史评分均值为 ${signals.reviews.averageRatingGiven}，可用于筛选口味稳定方案`);
  }
  if (strategy === 'quick_meals') {
    summary.push('优先推荐高成功率、步骤更短的菜谱进行执行');
  } else if (strategy === 'fat_loss') {
    summary.push('优先推荐低油、低糖、高饱腹感路线');
  } else if (strategy === 'muscle_gain') {
    summary.push('优先推荐高蛋白与训练后恢复友好路线');
  } else {
    summary.push('按均衡饮食策略给出搭配建议');
  }
  return summary;
}

function buildActions(strategy, profile) {
  const base = [
    '输出 3 个今日可执行菜谱候选（附推荐原因）',
    '为每个候选标注预计耗时、难度和失败风险',
    '给出 1 条明日可持续执行的衔接建议'
  ];
  if (profile?.preferences?.isVegetarian) {
    base.unshift('过滤所有含肉类主食材的候选');
  }
  if ((profile?.preferences?.allergens || []).length > 0) {
    base.unshift(`过滤过敏原：${profile.preferences.allergens.join('、')}`);
  }
  if ((profile?.preferences?.dislikedIngredients || []).length > 0) {
    base.unshift(`过滤不喜欢食材：${profile.preferences.dislikedIngredients.slice(0, 5).join('、')}`);
  }
  if ((profile?.preferences?.cuisinePreferences || []).length > 0) {
    base.push(`优先覆盖偏好菜系：${profile.preferences.cuisinePreferences.slice(0, 3).join('、')}`);
  }
  if (profile?.preferences?.scenarioPreferences?.weekdayQuickMeal) {
    base.push('工作日模式默认提高快手菜权重');
  }
  if (profile?.preferences?.budgetLevel === 'low') {
    base.push('预算优先：推荐高性价比食材组合');
  }
  if (strategy === 'quick_meals') {
    base.push('优先选择 30 分钟内可完成菜谱');
  }
  return base;
}

async function runAgent({ userId, goal }) {
  const runId = randomUUID();
  const startedAt = new Date();
  const timeline = [];

  timeline.push({
    at: new Date().toISOString(),
    type: 'memory_recall_start'
  });
  const memoryBefore = getUserMemory(userId);
  timeline.push({
    at: new Date().toISOString(),
    type: 'memory_recall_done',
    payload: { totalHistoricalGoals: memoryBefore.goals.length }
  });

  timeline.push({
    at: new Date().toISOString(),
    type: 'tool_call_start',
    payload: { tools: ['getUserProfile', 'getFavoriteSignals', 'getReviewSignals'] }
  });
  const [profile, favorites, reviews] = await Promise.all([
    getUserProfile(userId),
    getFavoriteSignals(userId),
    getReviewSignals(userId)
  ]);
  if (!profile) {
    throw new Error('USER_NOT_FOUND');
  }
  const context = { profile, favorites, reviews };
  timeline.push({
    at: new Date().toISOString(),
    type: 'tool_call_done'
  });

  const plan = buildPlan(goal, context);
  timeline.push({
    at: new Date().toISOString(),
    type: 'planning_done',
    payload: { strategy: plan.strategy }
  });

  const decision = {
    signalSummary: summarizeSignals(context, plan.strategy),
    nextActions: buildActions(plan.strategy, profile),
    confidence: context.favorites.totalFavorites >= 3 ? 'medium' : 'low'
  };
  timeline.push({
    at: new Date().toISOString(),
    type: 'decision_done',
    payload: { confidence: decision.confidence }
  });

  const finishedAt = new Date();
  const runRecord = {
    runId,
    goal,
    strategy: plan.strategy,
    startedAt: startedAt.toISOString(),
    finishedAt: finishedAt.toISOString(),
    decision
  };

  updateUserMemory(userId, (old) => {
    const goals = [goal, ...old.goals].slice(0, 20);
    const runHistory = [runRecord, ...(old.runHistory || [])].slice(0, 30);
    return {
      ...old,
      goals,
      lastPlan: plan,
      runHistory
    };
  });

  timeline.push({
    at: new Date().toISOString(),
    type: 'memory_write_done',
    payload: { savedRunId: runId }
  });

  return {
    runId,
    goal,
    plan,
    context: {
      profile: context.profile,
      favorites: {
        topCategories: context.favorites.topCategories,
        cookStatus: context.favorites.cookStatus,
        latestFavorites: context.favorites.latestFavorites
      },
      reviews: {
        totalReviews: context.reviews.totalReviews,
        averageRatingGiven: context.reviews.averageRatingGiven,
        recentReviews: context.reviews.recentReviews
      }
    },
    decision,
    timeline
  };
}

module.exports = {
  runAgent
};
