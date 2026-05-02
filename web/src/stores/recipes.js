import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { useUserStore } from './user'
import { useAuthStore } from './auth'

export const useRecipesStore = defineStore('recipes', () => {
  const categories = ref([])
  const tipsRecipes = ref([])
  const allRecipes = ref([])
  const loading = ref(false)
  const error = ref(null)

  const categoryList = computed(() => categories.value)
  const tipsList = computed(() => tipsRecipes.value)

  function normalizeTipText(text) {
    return String(text || '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase()
  }

  function dedupeTips(tips) {
    const seen = new Set()
    return tips.filter((tip) => {
      const name = normalizeTipText(tip.name)
      const content = normalizeTipText(tip.content)
      const key = `${name}__${content}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
  }

  const spicyKeywords = ['辣', '麻辣', '香辣', '剁椒', '小米辣', '辣椒', 'curry', 'spicy']
  const vegetarianBannedCategories = new Set(['meat_dish', 'aquatic'])
  const vegetarianBannedIngredients = ['鸡', '牛', '猪', '羊', '鸭', '鱼', '虾', '蟹', '贝', '火腿', '培根', '香肠', '肉']

  function getUserDietPreferences() {
    const authStore = useAuthStore()
    const prefs = authStore.user?.preferences || {}
    return {
      spiceLevel: Number(prefs.spiceLevel ?? 2),
      isVegetarian: Boolean(prefs.isVegetarian),
      allergens: Array.isArray(prefs.allergens) ? prefs.allergens.map((x) => String(x).toLowerCase()) : []
    }
  }

  function isSpicyRecipe(recipe) {
    const text = `${recipe.name || ''} ${(recipe.tips || []).join(' ')} ${recipe.content || ''}`.toLowerCase()
    return spicyKeywords.some((kw) => text.includes(kw))
  }

  function hasAllergen(recipe, allergens) {
    if (!allergens.length) return false
    const ingredients = (recipe.ingredients || []).map((x) => String(x).toLowerCase())
    return allergens.some((allergen) => ingredients.some((ing) => ing.includes(allergen)))
  }

  function violatesVegetarian(recipe) {
    if (vegetarianBannedCategories.has(recipe.category)) return true
    const ingredients = (recipe.ingredients || []).join(' ')
    return vegetarianBannedIngredients.some((kw) => ingredients.includes(kw))
  }

  function applyUserPreferenceFilter(recipes) {
    const prefs = getUserDietPreferences()
    return recipes.filter((recipe) => {
      if (prefs.isVegetarian && violatesVegetarian(recipe)) return false
      if (prefs.spiceLevel === 0 && isSpicyRecipe(recipe)) return false
      if (hasAllergen(recipe, prefs.allergens)) return false
      return true
    })
  }

  const recipesByCategory = computed(() => {
    return (categoryId) => {
      const category = categories.value.find(c => c.id === categoryId)
      return category ? category.recipes : []
    }
  })

  const getRecipeById = computed(() => {
    return (recipeId) => {
      return allRecipes.value.find(r => r.id === recipeId)
    }
  })

  const searchRecipes = computed(() => {
    return (keyword) => {
      const baseList = applyUserPreferenceFilter(allRecipes.value).filter((recipe) => recipe.category !== 'tips')
      if (!keyword) return baseList
      const lowerKeyword = keyword.toLowerCase()
      return baseList.filter(recipe => {
        return (
          recipe.name.toLowerCase().includes(lowerKeyword) ||
          (recipe.ingredients || []).some(ing => ing.toLowerCase().includes(lowerKeyword)) ||
          (recipe.steps || []).some(step => step.content.toLowerCase().includes(lowerKeyword)) ||
          (recipe.tips || []).some(tip => tip.toLowerCase().includes(lowerKeyword))
        )
      })
    }
  })

  const filterRecipes = computed(() => {
    return (filters) => {
      let result = applyUserPreferenceFilter(allRecipes.value)

      // 排除tips分类
      result = result.filter(recipe => recipe.category !== 'tips')

      if (filters.difficulty) {
        result = result.filter(r => r.difficulty === filters.difficulty)
      }

      if (filters.category) {
        result = result.filter(r => r.category === filters.category)
      }

      if (filters.ingredients) {
        result = result.filter(r =>
          (r.ingredients || []).some(ing => ing.toLowerCase().includes(filters.ingredients.toLowerCase()))
        )
      }

      return result
    }
  })

  const getRandomRecipes = computed(() => {
    return (count, filters = {}) => {
      let filtered = filterRecipes.value(filters)
      
      // 排除tips分类
      filtered = filtered.filter(recipe => recipe.category !== 'tips')

      if (filtered.length === 0) return []

      const shuffled = [...filtered].sort(() => 0.5 - Math.random())
      return shuffled.slice(0, count)
    }
  })

  async function loadRecipes() {
    loading.value = true
    error.value = null

    try {
      const response = await fetch('/data/recipes.json')
      if (!response.ok) {
        throw new Error('Failed to load recipes')
      }
      const data = await response.json()
      
      // 处理categories数据
      const processedCategories = [...data.categories]
      
      // 单独维护 tips，不与菜谱分类合并
      let processedTips = []
      if (data.tips) {
        processedTips = Object.entries(data.tips).map(([id, content]) => ({
          id: id,
          name: id.replace('学习-', ''),
          difficulty: 1,
          ingredients: [],
          tools: [],
          steps: [],
          tips: [],
          images: [],
          category: 'tips',
          content: content,
          starLevel: '3',
          relatedTips: []
        }))
        processedTips = dedupeTips(processedTips)
      }
      
      categories.value = processedCategories
      tipsRecipes.value = processedTips
      allRecipes.value = [...processedCategories.flatMap(cat => cat.recipes), ...processedTips]
    } catch (err) {
      error.value = err.message
      console.error('Error loading recipes:', err)
    } finally {
      loading.value = false
    }
  }

  // 计算用户偏好
  const getUserPreferences = () => {
    const userStore = useUserStore()
    const favorites = userStore.favorites
    
    if (favorites.length === 0) {
      return {
        categoryPreferences: {},
        difficultyPreferences: {},
        ingredientPreferences: {},
        avgDifficulty: 3 // 默认中等难度
      }
    }
    
    const categoryPreferences = {}
    const difficultyPreferences = {}
    const ingredientPreferences = {}
    let totalDifficulty = 0
    
    favorites.forEach(recipe => {
      const difficultyValue = typeof recipe?.difficulty === 'number'
        ? recipe.difficulty
        : Number.parseFloat(recipe?.difficulty) || 0
      // 类别偏好
      categoryPreferences[recipe.category] = (categoryPreferences[recipe.category] || 0) + 1
      
      // 难度偏好
      difficultyPreferences[difficultyValue] = (difficultyPreferences[difficultyValue] || 0) + 1
      totalDifficulty += difficultyValue
      
      // 食材偏好
      ;(recipe.ingredients || []).forEach(ing => {
        ingredientPreferences[ing] = (ingredientPreferences[ing] || 0) + 1
      })
    })
    
    return {
      categoryPreferences,
      difficultyPreferences,
      ingredientPreferences,
      avgDifficulty: totalDifficulty / favorites.length
    }
  }

  // 获取当前季节
  const getCurrentSeason = () => {
    const month = new Date().getMonth() + 1
    if (month >= 3 && month <= 5) return 'spring'
    if (month >= 6 && month <= 8) return 'summer'
    if (month >= 9 && month <= 11) return 'autumn'
    return 'winter'
  }

  // 获取当前时间适合的烹饪时间
  const getSuitableCookingTime = () => {
    const hour = new Date().getHours()
    if (hour >= 7 && hour <= 9) return 'short' // 早餐，时间短
    if (hour >= 11 && hour <= 13) return 'medium' // 午餐，时间中等
    if (hour >= 17 && hour <= 19) return 'long' // 晚餐，时间较长
    return 'medium' // 其他时间，中等
  }

  // 季节与菜品类别的映射
  const seasonCategoryMap = {
    spring: ['vegetable', 'soup', 'staple'],
    summer: ['cold_dish', 'drink', 'aquatic'],
    autumn: ['meat_dish', 'staple', 'dessert'],
    winter: ['soup', 'meat_dish', 'hot_pot']
  }

  // 烹饪时间与难度的映射
  const timeDifficultyMap = {
    short: [1, 2, 3], // 简单快速
    medium: [2, 3, 4], // 中等
    long: [3, 4, 5] // 复杂耗时
  }

  // 基于菜谱的相似推荐
  const getSimilarRecipes = computed(() => {
    return (recipeId, limit = 6) => {
      const recipe = allRecipes.value.find(r => r.id === recipeId)
      if (!recipe) return []
      
      return allRecipes.value
        .filter(r => r.id !== recipeId && r.category !== 'tips')
        .sort((a, b) => {
          let scoreA = 0, scoreB = 0
          // 类别匹配加分
          if (a.category === recipe.category) scoreA += 3
          if (b.category === recipe.category) scoreB += 3
          // 难度匹配加分
          if (Math.abs(a.difficulty - recipe.difficulty) <= 1) scoreA += 2
          if (Math.abs(b.difficulty - recipe.difficulty) <= 1) scoreB += 2
          // 食材相似性加分
          const baseIngs = recipe.ingredients || []
          const commonIngredientsA = (a.ingredients || []).filter(i => baseIngs.includes(i)).length
          const commonIngredientsB = (b.ingredients || []).filter(i => baseIngs.includes(i)).length
          scoreA += commonIngredientsA
          scoreB += commonIngredientsB
          return scoreB - scoreA
        })
        .slice(0, limit)
    }
  })

  // 综合个性化推荐
  const personalizedRecipes = computed(() => {
    const userStore = useUserStore()
    const favorites = userStore.favorites
    const history = userStore.history
    const preferences = getUserPreferences()
    const season = getCurrentSeason()
    const suitableTime = getSuitableCookingTime()
    
    // 预计算一些值，避免重复计算
    const seasonCategories = seasonCategoryMap[season] || []
    const suitableDifficulties = timeDifficultyMap[suitableTime] || [2, 3, 4]
    const favoriteIds = new Set(favorites.map(fav => fav.id))
    const historyIds = new Map()
    history.forEach(item => {
      historyIds.set(item.id, (historyIds.get(item.id) || 0) + 1)
    })
    
      return applyUserPreferenceFilter(allRecipes.value)
      .filter((recipe) => recipe.category !== 'tips')
      .filter(recipe => !favoriteIds.has(recipe.id))
      .map(recipe => {
        let score = 0
        const recipeIngredients = recipe.ingredients || []
        
        // 1. 收藏相似度
        favorites.forEach(fav => {
          const favDifficulty = typeof fav?.difficulty === 'number'
            ? fav.difficulty
            : Number.parseFloat(fav?.difficulty) || 0
          const recipeDifficulty = typeof recipe?.difficulty === 'number'
            ? recipe.difficulty
            : Number.parseFloat(recipe?.difficulty) || 0
          if (fav.category === recipe.category) score += 3
          if (Math.abs(favDifficulty - recipeDifficulty) <= 1) score += 2
          // 优化：使用Set来提高查找效率
          const commonIngredients = recipeIngredients.filter(ing => {
            return fav.ingredients && fav.ingredients.includes(ing)
          }).length
          score += commonIngredients * 1.5
        })
        
        // 2. 类别偏好
        const categoryScore = preferences.categoryPreferences[recipe.category] || 0
        score += categoryScore * 2
        
        // 3. 难度偏好
        const recipeDifficulty = typeof recipe?.difficulty === 'number'
          ? recipe.difficulty
          : Number.parseFloat(recipe?.difficulty) || 0
        const difficultyScore = preferences.difficultyPreferences[recipeDifficulty] || 0
        score += difficultyScore * 1.5
        
        // 4. 季节匹配
        if (seasonCategories.includes(recipe.category)) score += 4
        
        // 5. 时间匹配
        if (suitableDifficulties.includes(recipeDifficulty)) score += 3
        
        // 6. 食材偏好
        recipeIngredients.forEach(ing => {
          const ingredientScore = preferences.ingredientPreferences[ing] || 0
          score += ingredientScore * 0.5
        })
        
        // 7. 新鲜度（避免推荐太常见的）
        const viewCount = historyIds.get(recipe.id) || 0
        if (viewCount === 0) score += 2
        else if (viewCount === 1) score += 1
        
        return { recipe, score }
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 6)
      .map(item => item.recipe)
  })

  return {
    categories,
    allRecipes,
    tipsList,
    loading,
    error,
    categoryList,
    recipesByCategory,
    getRecipeById,
    searchRecipes,
    filterRecipes,
    getRandomRecipes,
    getSimilarRecipes,
    personalizedRecipes,
    applyUserPreferenceFilter,
    loadRecipes
  }
})
