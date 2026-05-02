import axios from 'axios';
import { API_URL } from './config';
import { getAuthHeader } from './http';

export const favoriteService = {
  async getFavorites() {
    const response = await axios.get(`${API_URL}/favorites`, {
      headers: getAuthHeader()
    });
    return response.data;
  },

  async addFavorite(recipe) {
    const response = await axios.post(`${API_URL}/favorites`, {
      recipeId: recipe.id,
      recipeName: recipe.name,
      recipeCategory: recipe.category,
      recipeDifficulty: recipe.difficulty,
      recipeImage: recipe.images && recipe.images.length > 0 ? recipe.images[0] : null
    }, {
      headers: getAuthHeader()
    });
    return response.data;
  },

  async removeFavorite(recipeId) {
    const response = await axios.delete(`${API_URL}/favorites/${recipeId}`, {
      headers: getAuthHeader()
    });
    return response.data;
  },

  async checkFavorite(recipeId) {
    const response = await axios.get(`${API_URL}/favorites/check/${recipeId}`, {
      headers: getAuthHeader()
    });
    return response.data.isFavorite;
  },

  async clearFavorites() {
    const response = await axios.delete(`${API_URL}/favorites`, {
      headers: getAuthHeader()
    });
    return response.data;
  },

  async updateCookStatus(recipeId, status) {
    const response = await axios.patch(`${API_URL}/favorites/${recipeId}/status`, {
      status
    }, {
      headers: getAuthHeader()
    });
    return response.data;
  }
};

export const reviewService = {
  async getRecipeReviews(recipeId, sort = 'newest') {
    const response = await axios.get(`${API_URL}/reviews/recipe/${recipeId}`, {
      params: { sort }
    });
    return response.data;
  },

  async getRecipeRating(recipeId) {
    const response = await axios.get(`${API_URL}/reviews/recipe/${recipeId}/rating`);
    return response.data;
  },

  async addReview({ recipeId, rating, comment, parentId = null, images = [] }) {
    const formData = new FormData();
    formData.append('recipeId', recipeId);
    formData.append('rating', rating);
    formData.append('comment', comment || '');
    if (parentId) {
      formData.append('parentId', parentId);
    }
    images.forEach((file) => formData.append('images', file));
    const response = await axios.post(`${API_URL}/reviews`, formData, {
      headers: getAuthHeader()
    });
    return response.data;
  },

  async getUserReview(recipeId) {
    const response = await axios.get(`${API_URL}/reviews/user/${recipeId}`, {
      headers: getAuthHeader()
    });
    return response.data;
  },

  async deleteReview(recipeId) {
    const response = await axios.delete(`${API_URL}/reviews/${recipeId}`, {
      headers: getAuthHeader()
    });
    return response.data;
  },

  async likeReview(reviewId) {
    const response = await axios.post(`${API_URL}/reviews/${reviewId}/like`, {}, {
      headers: getAuthHeader()
    });
    return response.data;
  }
};
