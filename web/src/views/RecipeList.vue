<template>
  <div class="recipe-list" :class="{ 'pair-recipe-list': isPairRecipeMode }">
    <div class="header">
      <div class="search-bar">
        <el-input
          v-model="searchKeyword"
          placeholder="搜索菜谱、食材..."
          size="large"
          clearable
          @input="onSearch"
        >
          <template #prefix>
            <el-icon><Search /></el-icon>
          </template>
        </el-input>
      </div>
      <div class="filters">
        <el-select
          v-model="filterDifficulty"
          placeholder="难度"
          clearable
          @change="applyFilters"
        >
          <el-option
            v-for="i in 5"
            :key="i"
            :label="'难度 ' + i + ' 星'"
            :value="i"
          />
        </el-select>
        <el-select
          v-model="filterCategory"
          placeholder="类别"
          clearable
          @change="applyFilters"
        >
          <el-option
            v-for="cat in recipesStore.categoryList"
            :key="cat.id"
            :label="cat.name"
            :value="cat.id"
          />
        </el-select>
      </div>
    </div>

    <div class="content">
      <aside class="sidebar">
        <h3 class="sidebar-title">分类</h3>
        <el-menu
          :default-active="activeCategory"
          class="category-menu"
          @select="onCategorySelect"
        >
          <el-menu-item index="">
            <el-icon><Menu /></el-icon>
            <span>全部</span>
          </el-menu-item>
          <el-menu-item
            v-for="cat in recipesStore.categoryList"
            :key="cat.id"
            :index="cat.id"
          >
            <template #title>{{ cat.name }}</template>
          </el-menu-item>
        </el-menu>
      </aside>

      <main class="main-content">
        <div v-if="filteredRecipes.length > 0" class="recipe-grid">
          <RecipeCard
            v-for="recipe in filteredRecipes"
            :key="recipe.id"
            :recipe="recipe"
            :navigation-query="detailNavigationQuery"
            :pair-pick-mode="isPairRecipeMode"
            :in-pair-cart="pairCartIds.has(String(recipe.id))"
            :partner-rec="partnerRec"
            @add-pair-cart="handleAddPairCart"
            @recommend-partner="handleRecommendPartner"
          />
        </div>
        <div v-else class="empty">
          <el-empty description="没有找到符合条件的菜谱" />
        </div>
      </main>
    </div>

    <div v-if="isPairRecipeMode" class="pair-recipe-dock">
      <div class="dock-inner">
        <div class="dock-main">
          <div class="dock-label">菜品收集栏</div>
          <div class="dock-chips">
            <el-tag
              v-for="item in pairRecipeCart"
              :key="`${item.dishId}-${item.userId}-${item.ts}`"
              class="dock-chip"
              closable
              @close="removeCartItem(item)"
            >
              {{ item.dishName }} · {{ cartLabel(item) }}
            </el-tag>
            <span v-if="!pairRecipeCart.length" class="dock-hint">点击卡片右下角「+」添加</span>
          </div>
        </div>
        <el-button type="primary" class="dock-enter" @click="enterPairCooking">
          进入双人做菜
        </el-button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Search, Menu } from '@element-plus/icons-vue'
import { ElMessage, ElNotification } from 'element-plus'
import { useRecipesStore } from '../stores/recipes'
import { usePairCookStore } from '../stores/pairCook'
import { useAuthStore } from '../stores/auth'
import RecipeCard from '../components/RecipeCard.vue'

const route = useRoute()
const router = useRouter()
const recipesStore = useRecipesStore()
const pairStore = usePairCookStore()
const authStore = useAuthStore()

const searchKeyword = ref('')
const filterDifficulty = ref('')
const filterCategory = ref('')
const activeCategory = ref('')
const lastRecommendEventId = ref(0)
let stopPollOnLeave = false

const isPairRecipeMode = computed(() => !!route.meta.pairRecipePick)

const partnerRec = computed(() => {
  const s = pairStore.session
  if (!s?.userAId || !isPairRecipeMode.value) return null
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

const pairRecipeCart = computed(() => {
  const cart = pairStore.session?.pairRecipeCart
  return Array.isArray(cart) ? cart : []
})

const pairCartIds = computed(() => {
  const set = new Set()
  for (const item of pairRecipeCart.value) {
    set.add(String(item.dishId))
  }
  return set
})

const filteredRecipes = computed(() => {
  let result = recipesStore
    .applyUserPreferenceFilter(recipesStore.allRecipes)
    .filter((recipe) => recipe.category !== 'tips')

  if (searchKeyword.value) {
    const keyword = searchKeyword.value.toLowerCase()
    result = result.filter(recipe =>
      recipe.name.toLowerCase().includes(keyword) ||
      (recipe.ingredients || []).some(ing => ing.toLowerCase().includes(keyword)) ||
      (recipe.steps || []).some(step => step.content.toLowerCase().includes(keyword)) ||
      (recipe.tips || []).some(tip => tip.toLowerCase().includes(keyword))
    )
  }

  if (filterDifficulty.value) {
    result = result.filter(r => r.difficulty === filterDifficulty.value)
  }

  if (filterCategory.value || activeCategory.value) {
    const category = filterCategory.value || activeCategory.value
    result = result.filter(r => r.category === category)
  }

  return result
})

const detailNavigationQuery = computed(() => {
  const selectedCategory = filterCategory.value || activeCategory.value
  const base = selectedCategory
    ? { scope: 'category', category: selectedCategory }
    : { scope: 'all' }
  if (isPairRecipeMode.value) {
    return { ...base, fromPair: '1' }
  }
  return base
})

function onSearch() {
  // 搜索时自动应用
}

function applyFilters() {
  // 筛选时自动应用
}

function onCategorySelect(index) {
  activeCategory.value = index
  filterCategory.value = ''
}

function cartLabel(item) {
  const uid = Number(authStore.user?.id)
  return Number(item.userId) === uid ? '我' : '对方'
}

function parseEventMeta(meta) {
  if (!meta) return {}
  if (typeof meta === 'object') return meta
  try {
    return JSON.parse(meta)
  } catch {
    return {}
  }
}

function initRecommendWatermark() {
  const events = pairStore.session?.events
  if (!Array.isArray(events)) {
    lastRecommendEventId.value = 0
    return
  }
  let max = 0
  for (const ev of events) {
    if (ev.eventType !== 'pair_recipe_recommend') continue
    const id = Number(ev.id)
    if (Number.isFinite(id) && id > max) max = id
  }
  lastRecommendEventId.value = max
}

function scanPartnerRecommends() {
  const events = pairStore.session?.events
  if (!Array.isArray(events) || !isPairRecipeMode.value) return
  const mine = Number(authStore.user?.id)
  for (const ev of events) {
    if (ev.eventType !== 'pair_recipe_recommend') continue
    if (Number(ev.actorId) === mine) continue
    const id = Number(ev.id)
    if (!Number.isFinite(id) || id <= lastRecommendEventId.value) continue
    lastRecommendEventId.value = id
    const meta = parseEventMeta(ev.meta)
    const dishName = meta.dishName || '一道菜'
    const remark = (meta.remark || '').trim()
    const who = (meta.fromUsername || '队友').trim() || '队友'
    const msg = remark
      ? `你的队友「${who}」（${remark}）将「${dishName}」推荐给您，请注意查看`
      : `你的队友「${who}」将「${dishName}」推荐给您，请注意查看`
    ElNotification({
      title: '队友推荐',
      message: msg,
      position: 'bottom-right',
      duration: 9000
    })
  }
}

watch(
  () => pairStore.session?.events,
  () => {
    scanPartnerRecommends()
  },
  { deep: true }
)

async function handleAddPairCart(recipe) {
  if (pairCartIds.value.has(String(recipe.id))) {
    ElMessage.info('已在收集栏中')
    return
  }
  try {
    await pairStore.updateRecipeCart({
      dishId: recipe.id,
      dishName: recipe.name,
      action: 'add'
    })
    ElMessage.success('已加入收集栏')
  } catch (error) {
    ElMessage.error(error?.response?.data?.error || '加入失败')
  }
}

async function handleRecommendPartner(recipe) {
  try {
    await pairStore.recommendRecipe({
      dishId: recipe.id,
      dishName: recipe.name
    })
    ElMessage.success('已发送推荐')
    await pairStore.refreshSession().catch(() => {})
  } catch (error) {
    ElMessage.error(error?.response?.data?.error || '发送失败')
  }
}

async function removeCartItem(item) {
  try {
    await pairStore.updateRecipeCart({
      dishId: String(item.dishId),
      dishName: String(item.dishName || ''),
      action: 'remove'
    })
  } catch (error) {
    ElMessage.error(error?.response?.data?.error || '移除失败')
  }
}

function pairEnterErrorMessage(error) {
  const fromApi = error?.response?.data?.error
  if (fromApi) return String(fromApi)
  const status = error?.response?.status
  const url = error?.config?.url ? String(error.config.url) : ''
  if (status === 404) {
    return `404：接口未命中（勿把 API 指到 3000；后端需含 POST /sessions/:id/dish）。${url ? url : ''}`
  }
  if (error?.message) return String(error.message)
  return '进入失败'
}

async function enterPairCooking() {
  const cart = pairRecipeCart.value
  try {
    await pairStore.refreshSession()
    if (!pairStore.session?.sessionId || pairStore.session.status !== 'active') {
      ElMessage.warning('会话已失效或未进入做菜阶段，请从分工页重新开始')
      router.replace('/pair/select')
      return
    }
    if (cart.length) {
      const first = cart[0]
      await pairStore.updateSessionDish({
        dishId: String(first.dishId),
        dishName: String(first.dishName || '双人协作')
      })
    }
    await pairStore.announceCookEntry()
    pairStore.stopSessionPolling()
    stopPollOnLeave = false
    router.push('/pair/session')
  } catch (error) {
    ElMessage.error(pairEnterErrorMessage(error))
  }
}

function teardownPairRecipePage() {
  if (stopPollOnLeave) {
    pairStore.stopSessionPolling()
  }
  stopPollOnLeave = false
}

async function setupPairRecipePage() {
  if (!authStore.isAuthenticated) {
    ElMessage.warning('请先登录')
    router.replace('/login')
    return
  }
  if (!pairStore.session?.sessionId || pairStore.session.status !== 'active') {
    ElMessage.warning('请先完成双人分工')
    router.replace('/pair/select')
    return
  }
  await pairStore.refreshSession().catch(() => {})
  initRecommendWatermark()
  scanPartnerRecommends()
  stopPollOnLeave = true
  pairStore.startSessionPolling(2500)
}

onMounted(async () => {
  await recipesStore.loadRecipes()
})

watch(
  isPairRecipeMode,
  async (pair) => {
    if (pair) {
      await setupPairRecipePage()
    } else {
      teardownPairRecipePage()
    }
  },
  { immediate: true }
)

onUnmounted(() => {
  teardownPairRecipePage()
})
</script>

<style scoped>
.recipe-list {
  padding: 20px 0;
}

.pair-recipe-list {
  padding-bottom: 120px;
}

.header {
  display: flex;
  gap: 20px;
  margin-bottom: 30px;
  align-items: center;
}

.search-bar {
  flex: 1;
  max-width: 500px;
}

.filters {
  display: flex;
  gap: 12px;
}

.content {
  display: flex;
  gap: 30px;
}

.sidebar {
  width: 200px;
  flex-shrink: 0;
  background: rgba(255, 255, 255, 0.65);
  border-radius: 12px;
  padding: 20px;
  backdrop-filter: blur(10px);
}

.sidebar-title {
  font-size: 18px;
  font-weight: 600;
  color: #303133;
  margin-bottom: 16px;
  padding-left: 20px;
}

.category-menu {
  border-right: none;
}

.main-content {
  flex: 1;
}

.recipe-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 24px;
}

.empty {
  padding: 80px 0;
}

.pair-recipe-dock {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 2000;
  padding: 12px 16px calc(12px + env(safe-area-inset-bottom));
  background: #ffffff;
  border-top: 1px solid #ebeef5;
  box-shadow: 0 -4px 16px rgba(0, 0, 0, 0.06);
}

.dock-inner {
  max-width: 1100px;
  margin: 0 auto;
  display: flex;
  align-items: center;
  gap: 16px;
  flex-wrap: wrap;
}

.dock-main {
  flex: 1;
  min-width: 0;
}

.dock-label {
  font-size: 13px;
  font-weight: 600;
  color: #606266;
  margin-bottom: 8px;
}

.dock-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  min-height: 32px;
}

.dock-chip {
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
}

.dock-hint {
  font-size: 13px;
  color: #909399;
}

.dock-enter {
  flex-shrink: 0;
}
</style>
