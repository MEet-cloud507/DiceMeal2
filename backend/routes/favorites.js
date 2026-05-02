const express = require('express');
const router = express.Router();
const prisma = require('../config/prisma');
const authMiddleware = require('../middleware/auth');
const ALLOWED_COOK_STATUS = new Set(['none', 'first_time', 'done', 'failed']);

// 获取用户的所有收藏
router.get('/', authMiddleware, async (req, res) => {
  try {
    const favorites = await prisma.favorite.findMany({
      where: { userId: req.user.id },
      orderBy: { favoritedAt: 'desc' }
    });
    res.json(favorites);
  } catch (error) {
    res.status(500).json({ error: '获取收藏失败' });
  }
});

// 添加收藏
router.post('/', authMiddleware, async (req, res) => {
  try {
    const { recipeId, recipeName, recipeCategory, recipeDifficulty, recipeImage } = req.body;
    
    // 检查是否已收藏
    const existing = await prisma.favorite.findUnique({
      where: {
        userId_recipeId: {
          userId: req.user.id,
          recipeId
        }
      }
    });
    
    if (existing) {
      return res.status(400).json({ error: '已经收藏过该菜谱' });
    }
    
    const favorite = await prisma.favorite.create({
      data: {
        userId: req.user.id,
        recipeId,
        recipeName,
        recipeCategory,
        recipeDifficulty,
        recipeImage,
        cookStatus: 'none',
        favoritedAt: new Date()
      }
    });
    
    res.status(201).json(favorite);
  } catch (error) {
    res.status(500).json({ error: '添加收藏失败' });
  }
});

// 更新收藏菜品的私有烹饪状态
router.patch('/:recipeId/status', authMiddleware, async (req, res) => {
  try {
    const { status } = req.body;
    if (!ALLOWED_COOK_STATUS.has(status)) {
      return res.status(400).json({ error: '无效的状态值' });
    }

    const updated = await prisma.favorite.updateMany({
      where: {
        userId: req.user.id,
        recipeId: req.params.recipeId
      },
      data: { cookStatus: status }
    });

    if (updated.count === 0) {
      return res.status(404).json({ error: '未找到该收藏' });
    }

    return res.json({ recipeId: req.params.recipeId, cookStatus: status });
  } catch (error) {
    return res.status(500).json({ error: '更新状态失败' });
  }
});

// 取消收藏
router.delete('/:recipeId', authMiddleware, async (req, res) => {
  try {
    const result = await prisma.favorite.deleteMany({
      where: { 
        userId: req.user.id, 
        recipeId: req.params.recipeId 
      }
    });
    
    if (result.count === 0) {
      return res.status(404).json({ error: '未找到该收藏' });
    }
    
    res.json({ message: '取消收藏成功' });
  } catch (error) {
    res.status(500).json({ error: '取消收藏失败' });
  }
});

// 检查是否已收藏
router.get('/check/:recipeId', authMiddleware, async (req, res) => {
  try {
    const favorite = await prisma.favorite.findUnique({
      where: {
        userId_recipeId: {
          userId: req.user.id,
          recipeId: req.params.recipeId
        }
      }
    });
    res.json({ isFavorite: !!favorite });
  } catch (error) {
    res.status(500).json({ error: '检查收藏状态失败' });
  }
});

// 清空所有收藏
router.delete('/', authMiddleware, async (req, res) => {
  try {
    await prisma.favorite.deleteMany({
      where: { userId: req.user.id }
    });
    res.json({ message: '清空收藏成功' });
  } catch (error) {
    res.status(500).json({ error: '清空收藏失败' });
  }
});

module.exports = router;
