const express = require('express');
const authMiddleware = require('../middleware/auth');
const createAgentRateLimit = require('../middleware/agentRateLimit');
const { buildPlan } = require('../services/agent/planner');
const { runAgent } = require('../services/agent/executor');
const { getUserMemory } = require('../services/agent/memoryStore');
const { getUserProfile, getFavoriteSignals, getReviewSignals } = require('../services/agent/tools');
const { markExecuteStart, markExecuteSuccess, markExecuteFailed, getMetrics } = require('../services/agent/metrics');

const router = express.Router();
const executeLimiter = createAgentRateLimit({ windowMs: 60 * 1000, max: 6 });

function validateGoal(rawGoal) {
  const goal = String(rawGoal || '').trim();
  if (!goal) return { ok: false, error: 'goal 不能为空' };
  if (goal.length > 500) return { ok: false, error: 'goal 长度不能超过 500 字符' };
  return { ok: true, goal };
}

router.post('/plan', authMiddleware, async (req, res) => {
  try {
    const validated = validateGoal(req.body?.goal);
    if (!validated.ok) {
      return res.status(400).json({ error: validated.error });
    }
    const goal = validated.goal;

    const [profile, favorites, reviews] = await Promise.all([
      getUserProfile(req.user.id),
      getFavoriteSignals(req.user.id),
      getReviewSignals(req.user.id)
    ]);
    const plan = buildPlan(goal, { profile, favorites, reviews });
    return res.json({ goal, plan });
  } catch (error) {
    return res.status(500).json({ error: '生成计划失败' });
  }
});

router.post('/execute', authMiddleware, executeLimiter, async (req, res) => {
  const startedAt = Date.now();
  markExecuteStart();
  try {
    const validated = validateGoal(req.body?.goal);
    if (!validated.ok) {
      markExecuteFailed(Date.now() - startedAt);
      return res.status(400).json({ error: validated.error });
    }
    const goal = validated.goal;
    const result = await runAgent({ userId: req.user.id, goal });
    markExecuteSuccess(Date.now() - startedAt);
    console.log(`[agent.execute] runId=${result.runId} userId=${req.user.id} strategy=${result.plan.strategy}`);
    return res.json(result);
  } catch (error) {
    markExecuteFailed(Date.now() - startedAt);
    console.error(`[agent.execute.error] userId=${req.user?.id || 'unknown'} message=${error.message}`);
    return res.status(500).json({ error: '执行 Agent 失败' });
  }
});

router.get('/runs/:runId', authMiddleware, (req, res) => {
  try {
    const memory = getUserMemory(req.user.id);
    const run = (memory.runHistory || []).find((item) => item.runId === req.params.runId);
    if (!run) {
      return res.status(404).json({ error: '未找到执行记录' });
    }
    return res.json(run);
  } catch (error) {
    return res.status(500).json({ error: '读取执行记录失败' });
  }
});

router.get('/memory', authMiddleware, (req, res) => {
  try {
    const memory = getUserMemory(req.user.id);
    return res.json(memory);
  } catch (error) {
    return res.status(500).json({ error: '读取记忆失败' });
  }
});

router.get('/metrics', authMiddleware, (_req, res) => {
  try {
    return res.json(getMetrics());
  } catch (error) {
    return res.status(500).json({ error: '读取指标失败' });
  }
});

module.exports = router;
