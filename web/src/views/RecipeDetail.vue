<template>
  <div class="recipe-detail">
    <div class="header">
      <el-button @click="goBack" :icon="ArrowLeft">返回</el-button>
      <h1 class="title">{{ recipe?.name }}</h1>
      <div class="header-actions">
        <el-button v-if="isFromPair" type="success" @click="addToPairCartFromDetail">
          加入本场收集栏
        </el-button>
        <el-button type="primary" @click="startCookMode">做这道菜</el-button>
        <el-button
          :type="isFavorite ? 'danger' : 'default'"
          :icon="isFavorite ? StarFilled : Star"
          @click="toggleFavorite"
        >
          {{ isFavorite ? '已收藏' : '收藏' }}
        </el-button>
      </div>
    </div>
    <el-button
      v-if="prevRecipe"
      class="floating-recipe-button prev-recipe-button"
      type="primary"
      :icon="ArrowLeft"
      @click="goToPrevRecipe"
    >
      上一道菜
    </el-button>
    <el-button
      v-if="nextRecipe"
      class="floating-recipe-button next-recipe-button"
      type="primary"
      :icon="ArrowRight"
      @click="goToNextRecipe"
    >
      下一道菜
    </el-button>

    <div v-if="recipe" class="content">
      <div class="images" v-if="recipe.images.length > 0">
        <el-carousel height="320px" :interval="5000">
          <el-carousel-item v-for="image in recipe.images" :key="image">
            <el-image :src="image" fit="cover" class="carousel-image" />
          </el-carousel-item>
        </el-carousel>
      </div>

      <div class="info">
        <div class="meta">
          <el-tag size="large">{{ getCategoryName(recipe.category) }}</el-tag>
          <el-rate
            :model-value="recipe.difficulty"
            :max="5"
            disabled
            show-score
            text-color="#ff9900"
            score-template="难度：{value}星"
          />
          <el-tag v-if="recipe.starLevel" type="warning" size="large">
            {{ recipe.starLevel }}星推荐
          </el-tag>
        </div>
        
        <div v-if="recipe.relatedTips && recipe.relatedTips.length > 0" class="tips">
          <h4 class="tips-title">相关烹饪技巧</h4>
          <div class="tips-list">
            <el-tag 
              v-for="tip in recipe.relatedTips" 
              :key="tip"
              size="small"
              class="tip-tag"
            >
              {{ tip }}
            </el-tag>
          </div>
        </div>
      </div>

      <div class="markdown-content" v-html="renderedContent"></div>
    </div>

    <div v-else class="loading">
      <el-skeleton :rows="10" animated />
    </div>

    <!-- 评价区域 -->
    <ReviewSection v-if="recipe" :recipe-id="recipe.id" />

    <!-- 你可能也喜欢 -->
    <div v-if="recipe && similarRecipes.length > 0" class="section">
      <h3 class="section-title">你可能也喜欢</h3>
      <div class="recipe-grid">
        <RecipeCard
          v-for="item in similarRecipes"
          :key="item.id"
          :recipe="item"
          :navigation-query="similarCardQuery"
          :pair-pick-mode="isFromPair"
          :in-pair-cart="pairCartIdSet.has(String(item.id))"
          :partner-rec="partnerRecForSimilar"
          @add-pair-cart="onSimilarAddPairCart"
          @recommend-partner="onSimilarRecommendPartner"
        />
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowLeft, ArrowRight, Star, StarFilled } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import { marked } from 'marked'
import { useRecipesStore } from '../stores/recipes'
import { useUserStore } from '../stores/user'
import { usePairCookStore } from '../stores/pairCook'
import { useAuthStore } from '../stores/auth'
import { playHeartBubble } from '../utils/sfx'
import RecipeCard from '../components/RecipeCard.vue'
import ReviewSection from '../components/ReviewSection.vue'

const route = useRoute()
const router = useRouter()
const recipesStore = useRecipesStore()
const userStore = useUserStore()
const pairStore = usePairCookStore()
const authStore = useAuthStore()

const recipe = ref(null)

const isFromPair = computed(
  () => route.query.fromPair === '1' && pairStore.session?.status === 'active'
)

const similarCardQuery = computed(() => {
  if (!isFromPair.value) return {}
  return {
    fromPair: '1',
    scope: route.query.scope,
    category: route.query.category
  }
})

const pairCartIdSet = computed(() => {
  const cart = pairStore.session?.pairRecipeCart
  if (!Array.isArray(cart)) return new Set()
  return new Set(cart.map((i) => String(i.dishId)))
})

const partnerRecForSimilar = computed(() => {
  const s = pairStore.session
  if (!s?.userAId || !isFromPair.value) return null
  const uid = Number(authStore.user?.id)
  const iAmA = Number(s.userAId) === uid
  const name = iAmA ? (s.partnerUserBName || '队友') : (s.partnerUserAName || '队友')
  const initial = (name && String(name).charAt(0)) || '友'
  const myNote = String(iAmA ? s.displayNoteFromUserA || '' : s.displayNoteFromUserB || '').trim()
  const subLine = myNote
    ? `备注：${myNote.length > 20 ? `${myNote.slice(0, 20)}…` : myNote}`
    : '亲密空间可配置展示备注'
  return { initial, subLine }
})

const isFavorite = computed(() => {
  return recipe.value ? userStore.isFavorite(recipe.value.id) : false
})

function moveFirstBodyImageUnderFirstH1(html) {
  if (!html) return html
  try {
    const parser = new DOMParser()
    const doc = parser.parseFromString(html, 'text/html')
    const h1 = doc.body.querySelector('h1')
    const img = doc.body.querySelector('img')
    if (!h1 || !img) return html

    if (h1.nextElementSibling === img) return html

    img.remove()
    h1.insertAdjacentElement('afterend', img)
    return doc.body.innerHTML
  } catch {
    return html
  }
}

const renderedContent = computed(() => {
  if (!recipe.value) return ''
  const html = marked(recipe.value.content)
  return moveFirstBodyImageUnderFirstH1(html)
})

const similarRecipes = computed(() => {
  if (!recipe.value) return []
  return recipesStore.getSimilarRecipes(recipe.value.id, 6)
})

const navigationRecipes = computed(() => {
  if (!recipe.value) return []
  if (route.query.scope === 'all') {
    return recipesStore.allRecipes.filter((item) => item.category !== 'tips')
  }
  if (route.query.scope === 'category' && route.query.category) {
    return recipesStore.allRecipes.filter((item) => item.category === route.query.category)
  }
  const currentCategory = recipesStore.categories.find(c => c.id === recipe.value.category)
  return currentCategory?.recipes || []
})

const currentIndexInCategory = computed(() => {
  if (!recipe.value || !navigationRecipes.value.length) return -1
  return navigationRecipes.value.findIndex(item => item.id === recipe.value.id)
})

const prevRecipe = computed(() => {
  const index = currentIndexInCategory.value
  if (index <= 0) return null
  return navigationRecipes.value[index - 1]
})

const nextRecipe = computed(() => {
  const index = currentIndexInCategory.value
  if (index < 0 || index >= navigationRecipes.value.length - 1) return null
  return navigationRecipes.value[index + 1]
})

const categoryNames = {
  'aquatic': '水产',
  'breakfast': '早餐',
  'condiment': '调料',
  'dessert': '甜品',
  'drink': '饮料',
  'meat_dish': '荤菜',
  'semi-finished': '半成品加工',
  'staple': '主食',
  'vegetable_dish': '素菜'
}

function getCategoryName(categoryId) {
  return categoryNames[categoryId] || categoryId
}

function goBack() {
  if (route.query.fromPair === '1') {
    router.push('/pair/recipes')
    return
  }
  router.back()
}

async function addToPairCartFromDetail() {
  if (!recipe.value) return
  if (pairCartIdSet.value.has(String(recipe.value.id))) {
    ElMessage.info('已在收集栏中')
    return
  }
  try {
    await pairStore.updateRecipeCart({
      dishId: recipe.value.id,
      dishName: recipe.value.name,
      action: 'add'
    })
    ElMessage.success('已加入收集栏')
  } catch (error) {
    ElMessage.error(error?.response?.data?.error || '加入失败')
  }
}

async function onSimilarAddPairCart(r) {
  if (pairCartIdSet.value.has(String(r.id))) {
    ElMessage.info('已在收集栏中')
    return
  }
  try {
    await pairStore.updateRecipeCart({
      dishId: r.id,
      dishName: r.name,
      action: 'add'
    })
    ElMessage.success('已加入收集栏')
  } catch (error) {
    ElMessage.error(error?.response?.data?.error || '加入失败')
  }
}

async function onSimilarRecommendPartner(r) {
  try {
    await pairStore.recommendRecipe({
      dishId: r.id,
      dishName: r.name
    })
    ElMessage.success('已发送推荐')
    await pairStore.refreshSession().catch(() => {})
  } catch (error) {
    ElMessage.error(error?.response?.data?.error || '发送失败')
  }
}

async function toggleFavorite() {
  if (recipe.value) {
    const wasFavorite = isFavorite.value
    await userStore.toggleFavorite(recipe.value)
    if (!wasFavorite) {
      playHeartBubble()
    }
  }
}

function startCookMode() {
  if (!recipe.value) return
  router.push({
    path: '/cook-mode',
    query: { ids: recipe.value.id }
  })
}

function loadCurrentRecipe() {
  const recipeId = route.params.id
  recipe.value = recipesStore.getRecipeById(recipeId)
  if (recipe.value) {
    userStore.addToHistory(recipe.value)
  }
}

function goToNextRecipe() {
  if (!nextRecipe.value) return
  router.push({
    path: `/recipes/${nextRecipe.value.id}`,
    query: { ...route.query }
  })
}

function goToPrevRecipe() {
  if (!prevRecipe.value) return
  router.push({
    path: `/recipes/${prevRecipe.value.id}`,
    query: { ...route.query }
  })
}

onMounted(async () => {
  if (!recipesStore.allRecipes.length) {
    await recipesStore.loadRecipes()
  }
  if (route.query.fromPair === '1' && pairStore.session?.sessionId) {
    await pairStore.refreshSession().catch(() => {})
  }
  loadCurrentRecipe()
})

watch(
  () => route.params.id,
  () => {
    loadCurrentRecipe()
  }
)
</script>

<style scoped>
.recipe-detail {
  max-width: 900px;
  margin: 0 auto;
  padding: 20px 0;
  position: relative;
}

.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 30px;
}

.header-actions {
  display: flex;
  gap: 10px;
}

.title {
  font-size: 32px;
  font-weight: 600;
  color: #303133;
  margin: 0;
}

.content {
  background: #fff;
  border-radius: 12px;
  padding: 30px;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.08);
}

.images {
  margin-bottom: 30px;
  max-width: 680px;
  margin-left: auto;
  margin-right: auto;
}

.carousel-image {
  width: 100%;
  height: 100%;
  object-fit: cover;
  border-radius: 8px;
}

.info {
  margin-bottom: 30px;
}

.meta {
  display: flex;
  align-items: center;
  gap: 20px;
  flex-wrap: wrap;
}

.tips {
  margin-top: 20px;
  padding-top: 20px;
  border-top: 1px solid #e4e7ed;
}

.tips-title {
  font-size: 16px;
  font-weight: 600;
  color: #303133;
  margin-bottom: 12px;
}

.tips-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.tip-tag {
  margin-bottom: 8px;
}

.markdown-content {
  line-height: 1.8;
  color: #303133;
}

.markdown-content :deep(h1) {
  font-size: 28px;
  margin-bottom: 20px;
  color: #303133;
}

.markdown-content :deep(h2) {
  font-size: 22px;
  margin-top: 30px;
  margin-bottom: 16px;
  color: #303133;
  border-bottom: 1px solid #e4e7ed;
  padding-bottom: 10px;
}

.markdown-content :deep(h3) {
  font-size: 18px;
  margin-top: 24px;
  margin-bottom: 12px;
  color: #303133;
}

.markdown-content :deep(p) {
  margin-bottom: 16px;
}

.markdown-content :deep(ul),
.markdown-content :deep(ol) {
  margin-bottom: 16px;
  padding-left: 24px;
}

.markdown-content :deep(li) {
  margin-bottom: 8px;
}

.markdown-content :deep(code) {
  background: #f5f7fa;
  padding: 2px 6px;
  border-radius: 4px;
  font-family: monospace;
}

.markdown-content :deep(pre) {
  background: #f5f7fa;
  padding: 16px;
  border-radius: 8px;
  overflow-x: auto;
  margin-bottom: 16px;
}

.markdown-content :deep(blockquote) {
  border-left: 4px solid #409eff;
  padding-left: 16px;
  margin-left: 0;
  color: #606266;
}

.markdown-content :deep(img) {
  max-width: 100%;
  height: auto;
  border-radius: 8px;
  margin: 16px 0;
}

.loading {
  padding: 40px;
  background: #fff;
  border-radius: 12px;
}

.section {
  margin-top: 40px;
}

.section-title {
  font-size: 24px;
  font-weight: 600;
  color: #303133;
  margin-bottom: 20px;
}

.recipe-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 24px;
}

.floating-recipe-button {
  position: fixed;
  top: 84px;
  z-index: 50;
}

.prev-recipe-button {
  left: 24px;
}

.next-recipe-button {
  right: 24px;
}

@media (max-width: 768px) {
  .floating-recipe-button {
    top: 76px;
  }

  .prev-recipe-button {
    left: 12px;
  }

  .next-recipe-button {
    right: 12px;
  }
}
</style>
