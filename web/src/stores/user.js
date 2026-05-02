import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { favoriteService } from '../services/api'
import { useAuthStore } from './auth'

export const useUserStore = defineStore('user', () => {
  const favorites = ref([])
  const history = ref(JSON.parse(localStorage.getItem('history') || '[]'))

  const isFavorite = computed(() => {
    return (recipeId) => favorites.value.some(item => item.recipeId === recipeId || item.id === recipeId)
  })

  const favoriteCount = computed(() => favorites.value.length)
  const historyCount = computed(() => history.value.length)

  function isAuthenticated() {
    const authStore = useAuthStore()
    return authStore.isAuthenticated
  }

  async function loadFavorites() {
    if (isAuthenticated()) {
      try {
        const data = await favoriteService.getFavorites()
        favorites.value = data.map(fav => ({
          id: fav.recipeId,
          recipeId: fav.recipeId,
          name: fav.recipeName,
          category: fav.recipeCategory,
          difficulty: fav.recipeDifficulty,
          images: fav.recipeImage ? [fav.recipeImage] : [],
          cookStatus: fav.cookStatus || 'none',
          ingredients: [],
          tools: [],
          steps: [],
          tips: [],
          content: '',
          starLevel: null,
          relatedTips: [],
          favoritedAt: fav.favoritedAt
        }))
      } catch (error) {
        console.error('加载收藏失败:', error)
        favorites.value = []
      }
    } else {
      favorites.value = JSON.parse(localStorage.getItem('favorites') || '[]')
    }
  }

  async function loadHistory() {
    // 历史数据目前只存储在localStorage中
    history.value = JSON.parse(localStorage.getItem('history') || '[]')
  }

  async function toggleFavorite(recipe) {
    if (isAuthenticated()) {
      try {
        const isFav = favorites.value.some(item => item.recipeId === recipe.id || item.id === recipe.id)
        
        if (isFav) {
          await favoriteService.removeFavorite(recipe.id)
          favorites.value = favorites.value.filter(item => item.recipeId !== recipe.id && item.id !== recipe.id)
        } else {
          await favoriteService.addFavorite(recipe)
          favorites.value.unshift({
            id: recipe.id,
            recipeId: recipe.id,
            name: recipe.name,
            category: recipe.category,
            difficulty: recipe.difficulty,
            images: recipe.images || [],
            cookStatus: 'none',
            ingredients: recipe.ingredients || [],
            tools: recipe.tools || [],
            steps: recipe.steps || [],
            tips: recipe.tips || [],
            content: recipe.content || '',
            starLevel: recipe.starLevel || null,
            relatedTips: recipe.relatedTips || [],
            favoritedAt: new Date().toISOString()
          })
        }
      } catch (error) {
        console.error('操作收藏失败:', error)
        throw error
      }
    } else {
      const index = favorites.value.findIndex(item => item.id === recipe.id)
      if (index === -1) {
        favorites.value.unshift({
          ...recipe,
          favoritedAt: new Date().toISOString()
        })
      } else {
        favorites.value.splice(index, 1)
      }
      saveFavorites()
    }
  }

  async function removeFromFavorites(recipeId) {
    if (isAuthenticated()) {
      try {
        await favoriteService.removeFavorite(recipeId)
        favorites.value = favorites.value.filter(item => item.recipeId !== recipeId && item.id !== recipeId)
      } catch (error) {
        console.error('删除收藏失败:', error)
        throw error
      }
    } else {
      const index = favorites.value.findIndex(item => item.id === recipeId)
      if (index !== -1) {
        favorites.value.splice(index, 1)
        saveFavorites()
      }
    }
  }

  function addToHistory(recipe) {
    const index = history.value.findIndex(item => item.id === recipe.id)
    if (index !== -1) {
      history.value.splice(index, 1)
    }
    history.value.unshift({
      ...recipe,
      viewedAt: new Date().toISOString()
    })
    if (history.value.length > 100) {
      history.value = history.value.slice(0, 100)
    }
    saveHistory()
  }

  async function clearFavorites() {
    if (isAuthenticated()) {
      try {
        await favoriteService.clearFavorites()
        favorites.value = []
      } catch (error) {
        console.error('清空收藏失败:', error)
        throw error
      }
    } else {
      favorites.value = []
      saveFavorites()
    }
  }

  async function updateFavoriteCookStatus(recipeId, status) {
    if (isAuthenticated()) {
      await favoriteService.updateCookStatus(recipeId, status)
    }
    const target = favorites.value.find(item => item.recipeId === recipeId || item.id === recipeId)
    if (target) {
      target.cookStatus = status
    }
    if (!isAuthenticated()) {
      saveFavorites()
    }
  }

  function clearHistory() {
    history.value = []
    saveHistory()
  }

  function saveFavorites() {
    localStorage.setItem('favorites', JSON.stringify(favorites.value))
  }

  function saveHistory() {
    localStorage.setItem('history', JSON.stringify(history.value))
  }

  return {
    favorites,
    history,
    isFavorite,
    favoriteCount,
    historyCount,
    loadFavorites,
    loadHistory,
    toggleFavorite,
    removeFromFavorites,
    addToHistory,
    clearFavorites,
    clearHistory,
    updateFavoriteCookStatus
  }
})
