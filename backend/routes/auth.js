const express = require('express');
const router = express.Router();
const prisma = require('../config/prisma');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { getJwtSecret } = require('../config/jwtSecret');
const authMiddleware = require('../middleware/auth');
const {
  parseAllergens,
  normalizeStringList,
  normalizeTasteWeights,
  safeParsePreferenceProfile,
  defaultPreferenceProfile
} = require('../services/userPreferences');

function normalizePreferences(input) {
  const spiceLevel = Math.min(3, Math.max(0, Number(input?.spiceLevel) || 2));
  const isVegetarian = Boolean(input?.isVegetarian);
  const baseProfile = defaultPreferenceProfile();
  const profile = {
    ...baseProfile,
    allergens: parseAllergens(input?.allergens ?? baseProfile.allergens),
    cuisinePreferences: normalizeStringList(input?.cuisinePreferences, 12),
    dislikedIngredients: normalizeStringList(input?.dislikedIngredients, 15),
    preferredCookingMethods: normalizeStringList(input?.preferredCookingMethods, 10),
    toolsAvailable: normalizeStringList(input?.toolsAvailable, 10),
    budgetLevel: ['low', 'medium', 'high'].includes(input?.budgetLevel) ? input.budgetLevel : 'medium',
    scenarioPreferences: {
      weekdayQuickMeal: input?.scenarioPreferences?.weekdayQuickMeal !== false,
      weekendExplore: input?.scenarioPreferences?.weekendExplore !== false,
      fitnessMode: Boolean(input?.scenarioPreferences?.fitnessMode)
    },
    tasteWeights: normalizeTasteWeights(input?.tasteWeights)
  };
  return { spiceLevel, isVegetarian, profile };
}

// 注册
router.post('/register', async (req, res) => {
  try {
    const { username, email, password } = req.body;
    const prefs = normalizePreferences(req.body);
    
    // 检查用户是否已存在
    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [
          { email },
          { username }
        ]
      }
    });
    
    if (existingUser) {
      return res.status(400).json({ error: '用户名或邮箱已存在' });
    }
    
    // 加密密码
    const hashedPassword = await bcrypt.hash(password, 10);
    
    // 创建用户
    const user = await prisma.user.create({
      data: {
        username,
        email,
        password: hashedPassword,
        spiceLevel: prefs.spiceLevel,
        isVegetarian: prefs.isVegetarian,
        allergens: JSON.stringify(prefs.profile)
      }
    });
    
    // 生成token
    const token = jwt.sign({ id: user.id }, getJwtSecret(), { expiresIn: '7d' });
    
    res.status(201).json({ 
      message: '注册成功', 
      token,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        preferences: {
          spiceLevel: user.spiceLevel,
          isVegetarian: user.isVegetarian,
          ...prefs.profile
        }
      }
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.get('/me', authMiddleware, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user) {
      return res.status(404).json({ error: '用户不存在' });
    }
    return res.json({
      id: user.id,
      username: user.username,
      email: user.email,
      preferences: {
        spiceLevel: user.spiceLevel,
        isVegetarian: user.isVegetarian,
        ...safeParsePreferenceProfile(user.allergens)
      }
    });
  } catch (error) {
    return res.status(500).json({ error: '获取用户信息失败' });
  }
});

router.put('/preferences', authMiddleware, async (req, res) => {
  try {
    const current = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: {
        spiceLevel: true,
        isVegetarian: true,
        allergens: true
      }
    });
    if (!current) {
      return res.status(404).json({ error: '用户不存在' });
    }

    const currentProfile = safeParsePreferenceProfile(current.allergens);
    const mergedInput = {
      spiceLevel: req.body?.spiceLevel ?? current.spiceLevel,
      isVegetarian: req.body?.isVegetarian ?? current.isVegetarian,
      allergens: req.body?.allergens ?? currentProfile.allergens,
      cuisinePreferences: req.body?.cuisinePreferences ?? currentProfile.cuisinePreferences,
      dislikedIngredients: req.body?.dislikedIngredients ?? currentProfile.dislikedIngredients,
      preferredCookingMethods: req.body?.preferredCookingMethods ?? currentProfile.preferredCookingMethods,
      toolsAvailable: req.body?.toolsAvailable ?? currentProfile.toolsAvailable,
      budgetLevel: req.body?.budgetLevel ?? currentProfile.budgetLevel,
      scenarioPreferences: {
        ...currentProfile.scenarioPreferences,
        ...(req.body?.scenarioPreferences || {})
      },
      tasteWeights: {
        ...currentProfile.tasteWeights,
        ...(req.body?.tasteWeights || {})
      }
    };

    const prefs = normalizePreferences(mergedInput);
    const updated = await prisma.user.update({
      where: { id: req.user.id },
      data: {
        spiceLevel: prefs.spiceLevel,
        isVegetarian: prefs.isVegetarian,
        allergens: JSON.stringify(prefs.profile)
      }
    });
    return res.json({
      id: updated.id,
      username: updated.username,
      email: updated.email,
      preferences: {
        spiceLevel: updated.spiceLevel,
        isVegetarian: updated.isVegetarian,
        ...prefs.profile
      }
    });
  } catch (error) {
    return res.status(500).json({ error: '更新偏好失败' });
  }
});

// 登录
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    
    const user = await prisma.user.findUnique({
      where: { email }
    });
    
    if (!user) {
      return res.status(404).json({ message: '用户不存在' });
    }
    
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: '密码错误' });
    }
    
    const token = jwt.sign({ id: user.id }, getJwtSecret(), { expiresIn: '7d' });
    
    res.json({ 
      token, 
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        preferences: {
          spiceLevel: user.spiceLevel,
          isVegetarian: user.isVegetarian,
          ...safeParsePreferenceProfile(user.allergens)
        }
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
