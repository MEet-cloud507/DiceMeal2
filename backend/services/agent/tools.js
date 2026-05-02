const prisma = require('../../config/prisma');
const { safeParsePreferenceProfile } = require('../userPreferences');

async function getUserProfile(userId) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      username: true,
      spiceLevel: true,
      isVegetarian: true,
      allergens: true
    }
  });

  if (!user) return null;
  const profile = safeParsePreferenceProfile(user.allergens);
  return {
    id: user.id,
    username: user.username,
    preferences: {
      spiceLevel: user.spiceLevel,
      isVegetarian: user.isVegetarian,
      ...profile
    }
  };
}

async function getFavoriteSignals(userId) {
  const favorites = await prisma.favorite.findMany({
    where: { userId },
    orderBy: { favoritedAt: 'desc' }
  });

  const categoryCount = {};
  const cookStatusCount = {};
  favorites.forEach((item) => {
    categoryCount[item.recipeCategory] = (categoryCount[item.recipeCategory] || 0) + 1;
    cookStatusCount[item.cookStatus] = (cookStatusCount[item.cookStatus] || 0) + 1;
  });

  return {
    totalFavorites: favorites.length,
    topCategories: Object.entries(categoryCount)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, count]) => ({ name, count })),
    cookStatus: cookStatusCount,
    latestFavorites: favorites.slice(0, 5)
  };
}

async function getReviewSignals(userId) {
  const reviews = await prisma.review.findMany({
    where: { userId, parentId: null },
    orderBy: { createdAt: 'desc' },
    select: {
      recipeId: true,
      rating: true,
      comment: true,
      createdAt: true
    }
  });

  const ratingAverage = reviews.length
    ? Math.round((reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length) * 10) / 10
    : 0;

  return {
    totalReviews: reviews.length,
    averageRatingGiven: ratingAverage,
    recentReviews: reviews.slice(0, 5)
  };
}

module.exports = {
  getUserProfile,
  getFavoriteSignals,
  getReviewSignals
};
