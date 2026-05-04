const jwt = require('jsonwebtoken');
const { getJwtSecret } = require('../config/jwtSecret');

module.exports = function(req, res, next) {
  const token = req.header('Authorization')?.replace('Bearer ', '');
  
  if (!token) {
    return res.status(401).json({ error: '未提供认证令牌' });
  }
  
  try {
    const decoded = jwt.verify(token, getJwtSecret());
    req.user = { ...decoded, id: Number(decoded.id) };
    next();
  } catch (error) {
    res.status(401).json({ error: '无效的令牌' });
  }
};
