<template>
  <div class="home">
    <div class="hero">
      <div class="mode-switch">
        <el-button @click="toggleMode">
          {{ isTakeoutMode ? '🍳自己做' : '不想自己做？' }}
        </el-button>
        <el-button class="pair-entry" type="success" @click="$router.push('/pair')">
          一起吃什么
        </el-button>
      </div>
      <h1 class="title">DiceMeal</h1>
      
      <div v-if="!isTakeoutMode" class="random-picker">
        <div class="picker-display">
          <span class="prefix">今天吃</span>
          <!-- 动画状态：显示多个滚动菜品 -->
          <div v-if="isAnimating" class="recipe-names-container">
            <div 
              v-for="(name, index) in animatingNames" 
              :key="index"
              class="recipe-name"
              :class="{ 'animating': true, 'active': index === activeIndex }"
              :style="{ animationDelay: `${index * 0.1}s` }"
            >
              {{ name }}
            </div>
          </div>
          <!-- 停止状态：只显示选中的菜品，与"今天吃"对齐 -->
          <span v-else-if="selectedRecipes.length > 0" class="selected-recipe-name">
            {{ selectedRecipes[0].name }}
          </span>
        </div>
        
        <!-- 显示选中的菜品卡片 -->
        <div v-if="!isAnimating && selectedRecipes.length > 0" class="selected-recipe-card">
          <RecipeCard :recipe="selectedRecipes[0]" />
        </div>
        
        <div class="picker-actions">
          <el-button
            v-if="!isAnimating"
            type="primary"
            size="large"
            @click="startAnimation"
          >
            开始随机
          </el-button>
          <el-button
            v-else
            type="danger"
            size="large"
            @click="stopAnimation"
          >
            停止
          </el-button>
          <el-button
            v-if="!isAnimating && selectedRecipes.length > 0"
            size="large"
            @click="startAnimation"
          >
            再换一个
          </el-button>
        </div>
      </div>

      <div v-else class="random-picker takeout-picker">
        <div class="picker-display">
          <span class="prefix">今天出去吃（外卖吃）</span>
          <div v-if="isTakeoutAnimating" class="recipe-names-container">
            <div
              v-for="(name, index) in takeoutAnimatingNames"
              :key="`takeout-${index}`"
              class="recipe-name"
              :class="{ 'animating': true, 'active': index === takeoutActiveIndex }"
              :style="{ animationDelay: `${index * 0.1}s` }"
            >
              {{ name }}
            </div>
          </div>
          <span v-else-if="selectedTakeoutName" class="selected-recipe-name">
            {{ selectedTakeoutName }}
          </span>
        </div>

        <div class="picker-actions">
          <el-button
            v-if="!isTakeoutAnimating"
            type="primary"
            size="large"
            @click="startTakeoutAnimation"
          >
            开始随机
          </el-button>
          <el-button
            v-else
            type="danger"
            size="large"
            @click="stopTakeoutAnimation"
          >
            停止
          </el-button>
          <el-button
            v-if="!isTakeoutAnimating && selectedTakeoutName"
            size="large"
            @click="startTakeoutAnimation"
          >
            再换一个
          </el-button>
        </div>
      </div>

      <div v-if="!isTakeoutMode" class="filters">
        <div class="filter-group">
          <span class="filter-label">难度：</span>
          <el-rate
            v-model="filters.difficulty"
            :max="5"
            clearable
            @change="onFilterChange"
          />
        </div>
        <div class="filter-group">
          <span class="filter-label">类别：</span>
          <el-select
            v-model="filters.category"
            placeholder="选择类别"
            clearable
            @change="onFilterChange"
          >
            <el-option
              v-for="cat in recipesStore.categoryList"
              :key="cat.id"
              :label="cat.name"
              :value="cat.id"
            />
          </el-select>
        </div>
        <div class="filter-group">
          <span class="filter-label">食材：</span>
          <el-input
            v-model="filters.ingredients"
            placeholder="输入食材关键词"
            clearable
            @input="onFilterChange"
          />
        </div>
      </div>
    </div>

    <!-- 个性化推荐 -->
    <div v-if="!isTakeoutMode && personalizedRecipes && personalizedRecipes.length > 0" class="section">
      <h2 class="section-title">为你推荐</h2>
      <div class="recipe-grid">
        <RecipeCard
          v-for="recipe in personalizedRecipes"
          :key="recipe.id"
          :recipe="recipe"
        />
      </div>
    </div>

    <!-- 随机推荐结果 -->
    <div v-if="!isTakeoutMode && selectedRecipes.length > 0" class="section">
      <h2 class="section-title">随机推荐</h2>
      <div class="recipe-grid">
        <RecipeCard
          v-for="recipe in selectedRecipes"
          :key="recipe.id"
          :recipe="recipe"
        />
      </div>
    </div>

    <div v-else-if="!isTakeoutMode" class="empty">
      <el-empty description="点击开始随机获取今日推荐" />
    </div>

  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { ElMessage } from 'element-plus'
import { useRecipesStore } from '../stores/recipes'
import { useAuthStore } from '../stores/auth'
import { useUserStore } from '../stores/user'
import { useDataLoader } from '../composables/useDataLoader'
import { playSoftDing } from '../utils/sfx'
import RecipeCard from '../components/RecipeCard.vue'

const recipesStore = useRecipesStore()
const authStore = useAuthStore()
const userStore = useUserStore()

const isAnimating = ref(false)
const selectedRecipes = ref([])
const animationInterval = ref(null)
const animatingNames = ref(['', '', '', '', ''])
const activeIndex = ref(0)
const currentRecipeName = ref('')
const isTakeoutAnimating = ref(false)
const selectedTakeoutName = ref('')
const takeoutAnimationInterval = ref(null)
const takeoutAnimatingNames = ref(['', '', '', '', ''])
const takeoutActiveIndex = ref(0)
const isTakeoutMode = ref(false)

const takeoutOptions = [
  '汉堡', '披萨', '麻辣烫', '麻辣香锅', '麻辣拌', '火锅', '烧烤', '烤鱼', '牛排', '牛杂煲',
  '肉蟹煲', '牛蛙煲', '鸡翅煲', '烤肉', '鸡公煲', '热辣卤', '冒烤鸭', '炸鸡', '米线', '日料',
  '螺狮粉', '小龙虾', '自助', '湘菜', '韩餐', '铁锅炖', '铁板土豆豆腐', '西餐', '酸辣粉', '海底捞',
  '烤肠', '铁板烧', '黄焖鸡', '冒菜', '鸡爪煲', '烤冷面', '手抓饼', '小笼包', '灌汤包', '煎饼果子',
  '馄饨', '抄手', '煎饺子', '煮饺子', '胡辣汤', '云吞', '兰州拉面', '热干面', '炸酱面', '三鲜面',
  '牛杂面（粉）', '牛肉面（粉）', '猪脚饭', '烧鸭饭', '煲仔饭', '烧鹅饭', '关东煮', '饭团'
]

const personalizedRecipes = computed(() => recipesStore.personalizedRecipes)

const filters = ref({
  difficulty: 0,
  category: '',
  ingredients: ''
})

const activeFilters = computed(() => {
  const result = {}
  if (filters.value.difficulty > 0) {
    result.difficulty = filters.value.difficulty
  }
  if (filters.value.category) {
    result.category = filters.value.category
  }
  if (filters.value.ingredients) {
    result.ingredients = filters.value.ingredients
  }
  return result
})

const availableRecipes = computed(() => {
  return recipesStore.filterRecipes(activeFilters.value)
})

function getRandomNames(count) {
  const names = []
  const recipes = availableRecipes.value
  for (let i = 0; i < count; i++) {
    const randomIndex = Math.floor(Math.random() * recipes.length)
    names.push(recipes[randomIndex]?.name || '')
  }
  return names
}

function startAnimation() {
  if (availableRecipes.value.length === 0) {
    ElMessage.warning('没有符合条件的菜谱')
    return
  }

  isAnimating.value = true
  selectedRecipes.value = []
  activeIndex.value = 0

  animationInterval.value = setInterval(() => {
    animatingNames.value = getRandomNames(5)
    activeIndex.value = (activeIndex.value + 1) % 5
  }, 80)
}

function stopAnimation() {
  isAnimating.value = false
  clearInterval(animationInterval.value)

  selectedRecipes.value = recipesStore.getRandomRecipes(6, activeFilters.value)
  if (selectedRecipes.value.length > 0) {
    playSoftDing()
  }
  if (selectedRecipes.value.length > 0) {
    animatingNames.value = selectedRecipes.value.slice(0, 5).map(r => r.name)
    activeIndex.value = 0
  }
}

function getRandomTakeoutNames(count) {
  const names = []
  for (let i = 0; i < count; i++) {
    const randomIndex = Math.floor(Math.random() * takeoutOptions.length)
    names.push(takeoutOptions[randomIndex] || '')
  }
  return names
}

function startTakeoutAnimation() {
  isTakeoutAnimating.value = true
  selectedTakeoutName.value = ''
  takeoutActiveIndex.value = 0

  takeoutAnimationInterval.value = setInterval(() => {
    takeoutAnimatingNames.value = getRandomTakeoutNames(5)
    takeoutActiveIndex.value = (takeoutActiveIndex.value + 1) % 5
  }, 80)
}

function stopTakeoutAnimation() {
  isTakeoutAnimating.value = false
  clearInterval(takeoutAnimationInterval.value)

  const randomIndex = Math.floor(Math.random() * takeoutOptions.length)
  selectedTakeoutName.value = takeoutOptions[randomIndex]
  takeoutAnimatingNames.value = getRandomTakeoutNames(5)
  takeoutActiveIndex.value = 0
}

function toggleMode() {
  isTakeoutMode.value = !isTakeoutMode.value
  const mode = isTakeoutMode.value ? 'takeout' : 'home'
  localStorage.setItem('home-mode', mode)
  window.dispatchEvent(new Event('home-mode-change'))
}

function onFilterChange() {
  if (!isAnimating.value) {
    selectedRecipes.value = []
    currentRecipeName.value = ''
  }
}

// 使用数据加载器处理认证状态变化和初始加载
useDataLoader(async () => {
  // 确保收藏数据已加载
  await userStore.loadFavorites()
})

onMounted(async () => {
  // 重置状态，确保每次进入页面时显示正常
  isAnimating.value = false
  selectedRecipes.value = []
  currentRecipeName.value = ''
  activeIndex.value = 0
  animatingNames.value = ['', '', '', '', '']
  isTakeoutAnimating.value = false
  selectedTakeoutName.value = ''
  takeoutActiveIndex.value = 0
  takeoutAnimatingNames.value = ['', '', '', '', '']
  isTakeoutMode.value = localStorage.getItem('home-mode') === 'takeout'
  
  // 确保过滤器重置
  filters.value = {
    difficulty: 0,
    category: '',
    ingredients: ''
  }
  
  // 确保数据已加载
  if (recipesStore.allRecipes.length === 0) {
    await recipesStore.loadRecipes()
  }

})

onUnmounted(() => {
  if (animationInterval.value) {
    clearInterval(animationInterval.value)
  }
  if (takeoutAnimationInterval.value) {
    clearInterval(takeoutAnimationInterval.value)
  }
})
</script>

<style scoped>
.home {
  padding: 20px 0;
}

.hero {
  position: relative;
  text-align: center;
  padding: 60px 40px;
  background: linear-gradient(180deg, rgba(255, 245, 250, 0.88), rgba(255, 255, 255, 0.82));
  border-radius: 24px;
  border: 1px solid rgba(255, 183, 206, 0.45);
  box-shadow: 0 10px 28px rgba(255, 143, 177, 0.16);
  margin-bottom: 40px;
  backdrop-filter: blur(10px);
}

.mode-switch {
  position: absolute;
  top: 16px;
  left: 16px;
  z-index: 2;
}

.mode-switch :deep(.el-button) {
  padding: 10px 18px;
  font-size: 15px;
  font-weight: 600;
  color: #ffffff;
  border: none;
  background: linear-gradient(135deg, #ff7eb3, #ff5f95);
  box-shadow: 0 8px 18px rgba(255, 95, 149, 0.35);
  transition: transform 0.2s ease, box-shadow 0.2s ease, opacity 0.2s ease;
}

.mode-switch :deep(.el-button:hover) {
  transform: translateY(-1px);
  box-shadow: 0 10px 22px rgba(255, 95, 149, 0.42);
  opacity: 0.95;
}

.mode-switch :deep(.el-button:active) {
  transform: translateY(0);
}

.pair-entry {
  margin-left: 8px;
}

.title {
  font-size: 48px;
  color: #ff6f9f;
  margin-bottom: 40px;
  font-weight: 600;
  letter-spacing: 1px;
}

.random-picker {
  margin-bottom: 40px;
}

.takeout-picker {
  margin-top: 20px;
}

.picker-display {
  font-size: 36px;
  margin-bottom: 30px;
  min-height: 60px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
}

.prefix {
  color: #7b6c7b;
}

.recipe-names-container {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  min-width: 200px;
}

.recipe-name {
  color: #909399;
  font-weight: 500;
  font-size: 20px;
  opacity: 0.5;
  transition: all 0.3s ease;
  line-height: 1.2;
}

.recipe-name.active {
  color: #ff6f9f;
  font-weight: bold;
  font-size: 36px;
  opacity: 1;
  transform: scale(1.05);
}

.recipe-name.animating {
  animation: slideIn 0.3s ease;
}

@keyframes slideIn {
  0% { 
    opacity: 0;
    transform: translateY(-10px);
  }
  100% { 
    opacity: 0.5;
    transform: translateY(0);
  }
}

.recipe-name.active.animating {
  animation: highlight 0.3s ease;
}

@keyframes highlight {
  0% { 
    opacity: 0.7;
    transform: scale(0.95);
  }
  100% { 
    opacity: 1;
    transform: scale(1.05);
  }
}

.selected-recipe-name {
  color: #ff6f9f;
  font-weight: bold;
  font-size: 36px;
  min-width: 200px;
  display: inline-block;
  animation: fadeIn 0.5s ease;
}

@keyframes fadeIn {
  0% { 
    opacity: 0;
    transform: translateY(10px);
  }
  100% { 
    opacity: 1;
    transform: translateY(0);
  }
}

.selected-recipe-card {
  margin: 30px auto;
  max-width: 320px;
  animation: fadeIn 0.5s ease;
}

.picker-actions {
  display: flex;
  gap: 20px;
  justify-content: center;
}

.filters {
  display: flex;
  justify-content: center;
  gap: 40px;
  flex-wrap: wrap;
  background: rgba(255, 255, 255, 0.72);
  border-radius: 18px;
  padding: 16px 18px;
  border: 1px solid rgba(126, 200, 255, 0.35);
}

.filter-group {
  display: flex;
  align-items: center;
  gap: 10px;
}

.filter-label {
  color: #7b6c7b;
  font-size: 14px;
}

.results {
  margin-top: 40px;
}

.section-title {
  font-size: 28px;
  color: #ff6f9f;
  margin-bottom: 30px;
  text-align: center;
}

.recipe-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 24px;
}

.empty {
  padding: 80px 0;
}

</style>
