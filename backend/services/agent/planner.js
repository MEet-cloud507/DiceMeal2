function inferStrategy(goalText) {
  const text = String(goalText || '').toLowerCase();
  if (text.includes('减脂') || text.includes('低卡') || text.includes('控糖')) {
    return 'fat_loss';
  }
  if (text.includes('增肌') || text.includes('蛋白')) {
    return 'muscle_gain';
  }
  if (text.includes('快手') || text.includes('省时') || text.includes('上班')) {
    return 'quick_meals';
  }
  return 'balanced';
}

function buildPlan(goal, context) {
  const strategy = inferStrategy(goal);
  const steps = [
    {
      id: 'step-1',
      type: 'memory_recall',
      title: '读取历史目标与执行结果',
      tool: 'memory_store'
    },
    {
      id: 'step-2',
      type: 'context_collect',
      title: '收集用户偏好、收藏与评价信号',
      tool: 'user_profile+favorites+reviews'
    },
    {
      id: 'step-3',
      type: 'reasoning',
      title: '根据目标进行策略推理与约束过滤',
      tool: 'planner'
    },
    {
      id: 'step-4',
      type: 'generation',
      title: '生成执行建议与后续动作',
      tool: 'recommendation_engine'
    },
    {
      id: 'step-5',
      type: 'memory_write',
      title: '写入本次执行轨迹到长期记忆',
      tool: 'memory_store'
    }
  ];

  return {
    goal,
    strategy,
    constraints: {
      isVegetarian: context?.profile?.preferences?.isVegetarian || false,
      allergens: context?.profile?.preferences?.allergens || [],
      spiceLevel: context?.profile?.preferences?.spiceLevel || 2
    },
    steps
  };
}

module.exports = {
  buildPlan
};
