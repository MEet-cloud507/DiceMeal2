const buckets = new Map();

function cleanup(now) {
  for (const [key, value] of buckets.entries()) {
    if (now - value.windowStart > value.windowMs * 2) {
      buckets.delete(key);
    }
  }
}

function createAgentRateLimit(options = {}) {
  const windowMs = Number(options.windowMs) || 60 * 1000;
  const max = Number(options.max) || 10;

  return function agentRateLimit(req, res, next) {
    const now = Date.now();
    cleanup(now);

    const userId = req.user?.id ? `u:${req.user.id}` : `ip:${req.ip || 'unknown'}`;
    const key = `${req.path}:${userId}`;
    const current = buckets.get(key);

    if (!current || now - current.windowStart > windowMs) {
      buckets.set(key, { count: 1, windowStart: now, windowMs });
      return next();
    }

    current.count += 1;
    if (current.count > max) {
      return res.status(429).json({ error: '请求过于频繁，请稍后重试' });
    }
    return next();
  };
}

module.exports = createAgentRateLimit;
