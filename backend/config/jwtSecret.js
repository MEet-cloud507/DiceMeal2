const JWT_FALLBACK = 'your-secret-key';
let warnedMissing = false;

/** 与历史行为一致：未配置时使用占位密钥；首次缺失时打印警告 */
function getJwtSecret() {
  const s = process.env.JWT_SECRET;
  if (s) return s;
  if (!warnedMissing) {
    warnedMissing = true;
    console.warn(
      '[jwt] JWT_SECRET 未设置，使用内置占位密钥。生产环境请务必配置 JWT_SECRET。'
    );
  }
  return JWT_FALLBACK;
}

module.exports = { getJwtSecret };
