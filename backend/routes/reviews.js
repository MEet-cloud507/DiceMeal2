const express = require('express');
const router = express.Router();
const prisma = require('../config/prisma');
const authMiddleware = require('../middleware/auth');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const uploadDir = path.join(__dirname, '..', 'uploads', 'reviews');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const allowedImageExts = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif']);
function isAllowedImage(file) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const mime = (file.mimetype || '').toLowerCase();
  // Disallow SVG to avoid scriptable content being served from our own domain.
  if (ext === '.svg' || mime === 'image/svg+xml') return false;
  if (!allowedImageExts.has(ext)) return false;
  return mime.startsWith('image/');
}

function cleanupUploadedFiles(files) {
  (files || []).forEach((f) => {
    if (!f?.path) return;
    fs.unlink(f.path, () => {});
  });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => cb(null, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${path.extname(file.originalname)}`)
});
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024, files: 4 },
  fileFilter: (_req, file, cb) => {
    if (!isAllowedImage(file)) return cb(new Error('仅支持 jpg/jpeg/png/webp/gif 图片'));
    cb(null, true);
  }
});

function parseImages(imagesText) {
  if (!imagesText) return [];
  try {
    return JSON.parse(imagesText);
  } catch (_e) {
    return [];
  }
}

// 获取某菜谱的所有评价
router.get('/recipe/:recipeId', async (req, res) => {
  try {
    const sort = req.query.sort || 'newest';
    const orderBy = sort === 'oldest'
      ? [{ createdAt: 'asc' }]
      : sort === 'rating'
        ? [{ rating: 'desc' }, { createdAt: 'desc' }]
        : sort === 'likes'
          ? [{ likes: 'desc' }, { createdAt: 'desc' }]
          : [{ createdAt: 'desc' }];
    const where = { recipeId: req.params.recipeId };
    const [reviews, ratingStats] = await Promise.all([
      prisma.review.findMany({
        where,
        include: {
          user: {
            select: {
              id: true,
              username: true
            }
          }
        },
        orderBy
      }),
      prisma.review.aggregate({
        where,
        _avg: { rating: true },
        _count: { rating: true }
      })
    ]);

    const averageRating = ratingStats._avg.rating
      ? Math.round(ratingStats._avg.rating * 10) / 10
      : 0;

    const reviewMap = new Map();
    const roots = [];
    reviews.forEach((review) => {
      reviewMap.set(review.id, {
        ...review,
        images: parseImages(review.images),
        replies: [],
        repliesCount: 0
      });
    });
    reviews.forEach((review) => {
      const current = reviewMap.get(review.id);
      if (review.parentId && reviewMap.has(review.parentId)) {
        reviewMap.get(review.parentId).replies.push(current);
      } else {
        roots.push(current);
      }
    });
    roots.forEach((root) => {
      root.repliesCount = root.replies.length;
    });

    res.json({
      reviews: roots,
      averageRating,
      totalReviews: ratingStats._count.rating,
      distribution: {
        1: reviews.filter((r) => r.rating === 1).length,
        2: reviews.filter((r) => r.rating === 2).length,
        3: reviews.filter((r) => r.rating === 3).length,
        4: reviews.filter((r) => r.rating === 4).length,
        5: reviews.filter((r) => r.rating === 5).length
      }
    });
  } catch (error) {
    res.status(500).json({ error: '获取评价失败' });
  }
});

// 获取菜谱的平均评分
router.get('/recipe/:recipeId/rating', async (req, res) => {
  try {
    const stats = await prisma.review.aggregate({
      where: { recipeId: req.params.recipeId },
      _avg: { rating: true },
      _count: { rating: true }
    });

    res.json({
      averageRating: stats._avg.rating ? Math.round(stats._avg.rating * 10) / 10 : 0,
      totalReviews: stats._count.rating
    });
  } catch (error) {
    res.status(500).json({ error: '获取评分失败' });
  }
});

// 添加评价
router.post('/', authMiddleware, upload.array('images', 4), async (req, res) => {
  try {
    const { recipeId, rating, comment, parentId } = req.body;
    const imageUrls = (req.files || []).map((file) => `/uploads/reviews/${file.filename}`);
    const parsedRating = Number(rating) || 5;
    const parsedParentId = parentId ? Number(parentId) : null;

    if (!parsedParentId) {
      const existing = await prisma.review.findFirst({
        where: {
          userId: req.user.id,
          recipeId,
          parentId: null
        }
      });
      if (existing) {
        const updated = await prisma.review.update({
          where: { id: existing.id },
          data: {
            rating: parsedRating,
            comment,
            images: JSON.stringify(imageUrls)
          }
        });
        return res.json({ ...updated, images: imageUrls });
      }
    }

    const review = await prisma.review.create({
      data: {
        userId: req.user.id,
        recipeId,
        rating: parsedRating,
        comment,
        parentId: parsedParentId,
        images: JSON.stringify(imageUrls),
        createdAt: new Date()
      }
    });

    res.status(201).json({ ...review, images: imageUrls });
  } catch (error) {
    cleanupUploadedFiles(req.files);
    res.status(500).json({ error: '添加评价失败' });
  }
});

// 获取用户的评价
router.get('/user/:recipeId', authMiddleware, async (req, res) => {
  try {
    const review = await prisma.review.findFirst({
      where: { 
        userId: req.user.id, 
        recipeId: req.params.recipeId 
      }
    });
    res.json(review || null);
  } catch (error) {
    res.status(500).json({ error: '获取用户评价失败' });
  }
});

// 删除评价
router.delete('/:recipeId', authMiddleware, async (req, res) => {
  try {
    const result = await prisma.review.deleteMany({
      where: { 
        userId: req.user.id, 
        recipeId: req.params.recipeId 
      }
    });
    
    if (result.count === 0) {
      return res.status(404).json({ error: '未找到该评价' });
    }
    
    res.json({ message: '删除评价成功' });
  } catch (error) {
    res.status(500).json({ error: '删除评价失败' });
  }
});

// 点赞评价
router.post('/:id/like', authMiddleware, async (req, res) => {
  try {
    const reviewId = Number(req.params.id);
    const updated = await prisma.review.update({
      where: { id: reviewId },
      data: { likes: { increment: 1 } }
    });
    res.json({ likes: updated.likes });
  } catch (error) {
    res.status(500).json({ error: '点赞失败' });
  }
});

module.exports = router;
