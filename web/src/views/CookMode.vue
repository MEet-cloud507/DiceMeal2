<template>
  <div class="cook-mode">
    <h2 class="title">沉浸式做菜模式</h2>

    <div v-if="phase === 'select'" class="card">
      <h3>1. 选择本次要做的菜</h3>
      <p class="desc">可添加多道菜，并调整执行顺序。</p>

      <div class="queue">
        <div v-for="(item, idx) in queue" :key="item.id" class="queue-item">
          <span>{{ idx + 1 }}. {{ item.name }}</span>
          <div class="actions">
            <el-button size="small" @click="moveUp(idx)" :disabled="idx === 0">上移</el-button>
            <el-button size="small" @click="moveDown(idx)" :disabled="idx === queue.length - 1">下移</el-button>
            <el-button size="small" type="danger" @click="removeRecipe(idx)">移除</el-button>
          </div>
        </div>
      </div>

      <div v-if="companionRecommendations.length > 0" class="recommend-panel">
        <h4>智能搭配推荐</h4>
        <p class="desc">基于你已选菜品和个人偏好，为你推荐 1-2 道更搭配的菜。</p>
        <div class="recommend-list">
          <div v-for="item in companionRecommendations" :key="item.id" class="recommend-item">
            <div>
              <div class="recommend-name">{{ item.name }}</div>
              <div class="recommend-meta">{{ item.reason }}</div>
            </div>
            <el-button size="small" type="primary" @click="addRecommended(item.id)">加入清单</el-button>
          </div>
        </div>
      </div>

      <el-divider />
      <el-select v-model="toAddRecipeId" filterable placeholder="选择菜品添加" style="width: 100%">
        <el-option v-for="r in availableRecipes" :key="r.id" :label="r.name" :value="r.id" />
      </el-select>
      <div class="footer-actions">
        <el-button @click="addRecipe">添加菜品</el-button>
        <el-button type="primary" :disabled="queue.length === 0" @click="startCooking">开始做菜</el-button>
      </div>
    </div>

    <div v-else-if="phase === 'prep'" class="card">
      <h3>2. 备菜环节 - {{ currentRecipe?.name }}</h3>
      <el-progress :percentage="prepProgress" />
      <div class="prep-adder">
        <el-input v-model="newPrepItem" placeholder="补充一个备菜项（如：葱花、一次性手套）" @keyup.enter="addPrepItem" />
        <el-button @click="addPrepItem">添加</el-button>
      </div>
      <div class="checklist">
        <el-checkbox v-for="(ing, i) in prepList" :key="`${currentRecipe.id}-ing-${i}`" v-model="prepChecks[currentRecipe.id][i]">
          {{ ing }}
        </el-checkbox>
      </div>
      <div class="footer-actions">
        <el-button @click="markAllPrepDone">全部备齐</el-button>
        <el-button type="primary" :disabled="prepProgress < 100" @click="phase = 'cook'">进入做菜</el-button>
      </div>
    </div>

    <div v-else-if="phase === 'cook'" class="card">
      <h3>3. 做菜环节 - {{ currentRecipe?.name }}</h3>
      <el-progress :percentage="cookProgress" />
      <div v-if="currentStep" class="step-box">
        <div class="step-title">当前步骤 {{ currentStepIndex + 1 }} / {{ stepList.length }}</div>
        <div class="step-content">{{ currentStep }}</div>
      </div>
      <div class="checklist">
        <el-checkbox v-for="(step, i) in stepList" :key="`${currentRecipe.id}-step-${i}`" v-model="stepChecks[currentRecipe.id][i]">
          步骤 {{ i + 1 }}：{{ step }}
        </el-checkbox>
      </div>
      <div class="footer-actions">
        <el-button @click="completeCurrentStep" :disabled="!currentStep">完成当前步骤</el-button>
        <el-button type="primary" :disabled="cookProgress < 100" @click="phase = 'done'">进入完成环节</el-button>
      </div>
    </div>

    <div v-else class="card">
      <h3>4. 完成环节 - {{ currentRecipe?.name }}</h3>
      <p class="desc">当前菜品已完成。你可以继续下一道菜，或结束本次任务。</p>
      <div class="footer-actions">
        <el-button type="success" @click="continueNextDish">继续下一道菜</el-button>
        <el-button type="primary" @click="showFinishOptions = true">完成任务</el-button>
      </div>

      <div v-if="showFinishOptions" class="finish-panel">
        <el-switch v-model="shareToReview" active-text="完成后上传到评论区" />
        <el-input
          v-if="shareToReview"
          v-model="shareComment"
          type="textarea"
          :rows="3"
          placeholder="写一句完成感想（可选）"
        />
        <el-upload
          v-if="shareToReview"
          v-model:file-list="shareFiles"
          :auto-upload="false"
          :limit="4"
          list-type="picture-card"
          accept="image/*"
        >
          <span>上传成品图</span>
        </el-upload>
        <div class="footer-actions">
          <el-button @click="exitMode">直接退出</el-button>
          <el-button type="primary" :loading="submittingShare" @click="finishTask">提交并退出</el-button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useRecipesStore } from '../stores/recipes'
import { reviewService } from '../services/api'
import { useAuthStore } from '../stores/auth'
import { cleanStepText, extractPrepItemsFromContent, extractStepsFromContent } from '../utils/recipeCookText'

const route = useRoute()
const router = useRouter()
const recipesStore = useRecipesStore()
const authStore = useAuthStore()

const phase = ref('select')
const queue = ref([])
const currentIndex = ref(0)
const toAddRecipeId = ref('')
const prepChecks = ref({})
const stepChecks = ref({})
const showFinishOptions = ref(false)
const shareToReview = ref(false)
const shareComment = ref('')
const shareFiles = ref([])
const submittingShare = ref(false)
const newPrepItem = ref('')
const manualPrepItems = ref({})

const availableRecipes = computed(() => recipesStore.applyUserPreferenceFilter(recipesStore.allRecipes))
const currentRecipe = computed(() => queue.value[currentIndex.value] || null)
const companionCategoryMap = {
  meat_dish: ['vegetable_dish', 'soup', 'staple', 'drink'],
  aquatic: ['vegetable_dish', 'soup', 'staple'],
  vegetable_dish: ['meat_dish', 'aquatic', 'soup'],
  staple: ['meat_dish', 'vegetable_dish', 'soup'],
  breakfast: ['drink', 'staple'],
  dessert: ['drink'],
  drink: ['dessert', 'breakfast'],
  soup: ['meat_dish', 'vegetable_dish', 'staple']
}

function normalizeIngredientList(recipe) {
  return (recipe?.ingredients || [])
    .map((ing) => String(ing || '').toLowerCase())
    .filter(Boolean)
}

const companionRecommendations = computed(() => {
  if (queue.value.length === 0) return []
  const selectedIds = new Set(queue.value.map((r) => r.id))
  const selectedCategories = queue.value.map((r) => r.category)
  const selectedIngredients = new Set(queue.value.flatMap(normalizeIngredientList))
  const preference = authStore.user?.preferences || {}
  const scenarioPref = preference.scenarioPreferences || {}
  const filteredRecipes = recipesStore
    .applyUserPreferenceFilter(recipesStore.allRecipes)
    .filter((r) => r.category !== 'tips' && !selectedIds.has(r.id))

  const scored = filteredRecipes
    .map((candidate) => {
      let score = 0
      let reason = ''
      const candidateCategory = candidate.category
      const supportCategories = selectedCategories.filter((cat) => (companionCategoryMap[cat] || []).includes(candidateCategory))
      if (supportCategories.length > 0) {
        score += 3 + Math.min(2, supportCategories.length)
        reason = '与已选菜品类别更互补'
      }

      const candidateIngredients = normalizeIngredientList(candidate)
      const overlap = candidateIngredients.filter((ing) => selectedIngredients.has(ing)).length
      if (overlap >= 3) score -= 2
      else if (overlap <= 1) score += 1

      const avgDifficulty = queue.value.reduce((sum, r) => sum + (Number(r.difficulty) || 0), 0) / queue.value.length
      const difficultyGap = Math.abs((Number(candidate.difficulty) || 0) - avgDifficulty)
      if (difficultyGap <= 1) score += 1

      if (scenarioPref.weekdayQuickMeal && (Number(candidate.difficulty) || 0) <= 3) {
        score += 1
        if (!reason) reason = '匹配你的工作日快手偏好'
      }

      if (!reason) {
        reason = '与当前菜单风格和难度更匹配'
      }

      return { ...candidate, score, reason }
    })
    .filter((item) => item.score >= 4)
    .sort((a, b) => b.score - a.score)
    .slice(0, 2)

  return scored
})

const prepList = computed(() => {
  const recipeId = currentRecipe.value?.id
  const explicit = (currentRecipe.value?.ingredients || []).filter(Boolean)
  const base = explicit.length ? explicit : extractPrepItemsFromContent(currentRecipe.value?.content || '')
  const manual = recipeId ? (manualPrepItems.value[recipeId] || []) : []
  return [...base, ...manual]
})
const stepList = computed(() => {
  const explicit = (currentRecipe.value?.steps || [])
    .map((s) => (typeof s === 'string' ? s : s?.content || ''))
    .map(cleanStepText)
    .filter(Boolean)
  if (explicit.length) return explicit
  return extractStepsFromContent(currentRecipe.value?.content || '').map(cleanStepText).filter(Boolean)
})
const prepProgress = computed(() => {
  const list = prepList.value
  if (!list.length) return 100
  const checks = prepChecks.value[currentRecipe.value?.id] || []
  return Math.round((checks.filter(Boolean).length / list.length) * 100)
})
const cookProgress = computed(() => {
  const list = stepList.value
  if (!list.length) return 100
  const checks = stepChecks.value[currentRecipe.value?.id] || []
  return Math.round((checks.filter(Boolean).length / list.length) * 100)
})
const currentStepIndex = computed(() => {
  const checks = stepChecks.value[currentRecipe.value?.id] || []
  const idx = checks.findIndex((x) => !x)
  return idx === -1 ? stepList.value.length : idx
})
const currentStep = computed(() => stepList.value[currentStepIndex.value] || '')

function ensureChecklist(recipe) {
  if (!recipe) return
  if (!prepChecks.value[recipe.id]) {
    const rawPrep = (recipe.ingredients || []).filter(Boolean)
    const fallbackPrep = rawPrep.length ? rawPrep : extractPrepItemsFromContent(recipe.content || '')
    const manual = manualPrepItems.value[recipe.id] || []
    prepChecks.value[recipe.id] = [...fallbackPrep, ...manual].map(() => false)
  }
  if (!stepChecks.value[recipe.id]) {
    const explicitSteps = (recipe.steps || [])
      .map((s) => (typeof s === 'string' ? s : s?.content || ''))
      .filter(Boolean)
    const fallbackSteps = explicitSteps.length ? explicitSteps : extractStepsFromContent(recipe.content || '')
    stepChecks.value[recipe.id] = fallbackSteps.map(() => false)
  }
}

function addPrepItem() {
  if (!currentRecipe.value) return
  const text = newPrepItem.value.trim()
  if (!text) return
  const recipeId = currentRecipe.value.id
  if (!manualPrepItems.value[recipeId]) {
    manualPrepItems.value[recipeId] = []
  }
  manualPrepItems.value[recipeId].push(text)
  if (!prepChecks.value[recipeId]) {
    prepChecks.value[recipeId] = []
  }
  prepChecks.value[recipeId].push(false)
  newPrepItem.value = ''
}

function addRecipe() {
  if (!toAddRecipeId.value) return
  const found = recipesStore.getRecipeById(toAddRecipeId.value)
  if (!found) return
  if (queue.value.some((r) => r.id === found.id)) {
    ElMessage.warning('该菜已在清单中')
    return
  }
  queue.value.push(found)
  ensureChecklist(found)
  toAddRecipeId.value = ''
}

function addRecommended(recipeId) {
  toAddRecipeId.value = recipeId
  addRecipe()
}

function removeRecipe(idx) {
  queue.value.splice(idx, 1)
}

function moveUp(idx) {
  if (idx <= 0) return
  const temp = queue.value[idx - 1]
  queue.value[idx - 1] = queue.value[idx]
  queue.value[idx] = temp
}

function moveDown(idx) {
  if (idx >= queue.value.length - 1) return
  const temp = queue.value[idx + 1]
  queue.value[idx + 1] = queue.value[idx]
  queue.value[idx] = temp
}

function startCooking() {
  currentIndex.value = 0
  ensureChecklist(currentRecipe.value)
  phase.value = 'prep'
}

function markAllPrepDone() {
  if (!currentRecipe.value) return
  prepChecks.value[currentRecipe.value.id] = prepList.value.map(() => true)
}

function completeCurrentStep() {
  if (!currentRecipe.value) return
  const idx = currentStepIndex.value
  if (idx >= stepList.value.length) return
  stepChecks.value[currentRecipe.value.id][idx] = true
}

function continueNextDish() {
  if (currentIndex.value < queue.value.length - 1) {
    currentIndex.value += 1
    ensureChecklist(currentRecipe.value)
    phase.value = 'prep'
    showFinishOptions.value = false
    shareToReview.value = false
    shareComment.value = ''
    shareFiles.value = []
    return
  }
  ElMessage.success('所有菜品已完成')
}

async function finishTask() {
  if (!shareToReview.value) {
    exitMode()
    return
  }
  if (!authStore.isAuthenticated) {
    ElMessage.warning('请先登录后再分享到评论区')
    return
  }
  if (!currentRecipe.value) return
  submittingShare.value = true
  try {
    await reviewService.addReview({
      recipeId: currentRecipe.value.id,
      rating: 5,
      comment: shareComment.value || '沉浸式做菜模式完成打卡',
      images: shareFiles.value.map((f) => f.raw).filter(Boolean)
    })
    ElMessage.success('已分享至评论区')
    exitMode()
  } catch (_e) {
    ElMessage.error('分享失败')
  } finally {
    submittingShare.value = false
  }
}

function exitMode() {
  router.push('/recipes')
}

onMounted(async () => {
  if (!recipesStore.allRecipes.length) {
    await recipesStore.loadRecipes()
  }
  const initialIds = String(route.query.ids || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  if (initialIds.length) {
    const preselected = initialIds
      .map((id) => recipesStore.getRecipeById(id))
      .filter(Boolean)
    queue.value = preselected
    preselected.forEach(ensureChecklist)
  }
})
</script>

<style scoped>
.cook-mode { max-width: 900px; margin: 0 auto; padding: 20px 0; }
.title { margin-bottom: 16px; }
.card { background: rgba(255,255,255,0.72); border-radius: 12px; padding: 20px; }
.desc { color: #606266; margin-bottom: 12px; }
.queue { display: flex; flex-direction: column; gap: 10px; margin-bottom: 12px; }
.queue-item { display: flex; justify-content: space-between; align-items: center; background: #f5f7fa; border-radius: 8px; padding: 10px 12px; }
.actions { display: flex; gap: 8px; }
.footer-actions { margin-top: 14px; display: flex; gap: 10px; flex-wrap: wrap; }
.checklist { display: flex; flex-direction: column; gap: 10px; margin-top: 16px; }
.recommend-panel { margin: 14px 0 4px; background: #f7fbff; border: 1px solid #d9ecff; border-radius: 8px; padding: 12px; }
.recommend-list { display: flex; flex-direction: column; gap: 10px; }
.recommend-item { display: flex; justify-content: space-between; align-items: center; gap: 12px; background: #fff; border-radius: 8px; padding: 10px; }
.recommend-name { font-weight: 600; color: #303133; }
.recommend-meta { margin-top: 4px; font-size: 12px; color: #606266; }
.prep-adder { display: flex; gap: 8px; margin-top: 14px; }
.step-box { margin-top: 16px; background: #f5f7fa; border-radius: 8px; padding: 12px; }
.step-title { font-weight: 600; margin-bottom: 6px; }
.step-content { white-space: pre-wrap; line-height: 1.7; }
.finish-panel { margin-top: 16px; border-top: 1px solid #e4e7ed; padding-top: 16px; display: flex; flex-direction: column; gap: 12px; }
</style>
