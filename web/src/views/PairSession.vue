<template>
  <div class="pair-page">
    <el-card>
      <template #header><div class="title">双人做菜</div></template>
      <div v-if="store.session">
        <el-alert
          v-if="cookInviteNoResponseUi"
          class="cook-noresp-alert"
          type="warning"
          title="对方无响应"
          :closable="false"
          show-icon
        >
          <div class="cook-noresp-btns">
            <el-button type="primary" size="small" @click="onCookInviteRemind">提醒</el-button>
            <el-button size="small" @click="onCookInviteAbort">结束</el-button>
          </div>
        </el-alert>

        <p class="dish-line">菜品：{{ store.session.dishName }}</p>
        <p v-if="roleSummary" class="role-line">分工：{{ roleSummary }}</p>
        <a
          v-if="store.session.dishId"
          class="detail-link"
          :href="`/recipes/${encodeURIComponent(store.session.dishId)}`"
          target="_blank"
          rel="noopener noreferrer"
        >
          查看菜谱详情（食材处理等说明）
        </a>

        <!-- 采购清单 -->
        <div v-if="!groceryDone" class="grocery-card">
          <div class="grocery-card-head">
            <h3 class="section-title">采购清单</h3>
            <el-button class="grocery-skip-top" text type="primary" @click="onGrocerySkip">跳过买菜</el-button>
          </div>
          <p v-if="groceryMergeHint" class="grocery-merge-hint">{{ groceryMergeHint }}</p>
          <p class="hint">勾选已买齐的项；无采购可点右上角「跳过买菜」；全部勾选或空清单后可点「采购完成」。</p>
          <div v-if="localList.length" class="shop-checks">
            <el-checkbox
              v-for="it in localList"
              :key="it.id"
              v-model="it.checked"
              @change="persistShoppingList"
            >
              {{ it.text }}
            </el-checkbox>
          </div>
          <p v-else class="empty-shop">清单为空，可手动添加常用项。</p>
          <div class="shop-add">
            <el-input
              v-model="newShopItem"
              class="shop-add-input"
              placeholder="添加一项（如：生抽 500ml）"
              @keyup.enter="addShopItem"
            />
            <el-button @click="addShopItem">添加</el-button>
          </div>
          <div class="shop-actions">
            <el-button type="primary" :disabled="!canMarkGroceryDone" @click="onGroceryComplete">采购完成</el-button>
          </div>
        </div>

        <el-alert
          v-if="groceryDone && prepHandoffWaitUi"
          type="info"
          title="备菜大步骤已完成"
          description="等待做菜方在右下角弹窗点击「开始烹饪」后，将进入「烹饪」大步骤。"
          show-icon
          :closable="false"
          class="mb-alert"
        />

        <template v-if="groceryDone">
          <p class="step-meta">当前大步骤：{{ store.session.currentStepNo }} / {{ store.session.steps?.length || 0 }}</p>
          <el-steps :active="store.session.currentStepNo - 1" finish-status="success">
            <el-step v-for="step in store.session.steps" :key="step.stepNo" :title="step.stepName" />
          </el-steps>

          <!-- 备菜：仅备菜方操作；做菜方只读同步 -->
          <div v-if="showPrepOperatorCard" class="immersive-card card">
            <h2 class="imm-title">沉浸式做菜模式</h2>
            <h3 class="imm-sub">2. 备菜环节 - {{ store.session.dishName }}</h3>
            <p class="imm-hint">勾选会实时同步给对方；双方均点击「我已完成当前步骤」后一起进入下一环节。</p>
            <el-progress :percentage="pairPrepProgress" />
            <div class="prep-adder">
              <el-input
                v-model="newPairPrepItem"
                placeholder="补充一个备菜项（如：葱花、一次性手套）"
                @keyup.enter="addPairPrepItem"
              />
              <el-button @click="addPairPrepItem">添加</el-button>
            </div>
            <div class="checklist">
              <el-checkbox v-for="(row, i) in prepOperatorRows" :key="row.key" v-model="pairPrepChecks[i]">
                <template v-if="row.isProcess">
                  <span class="prep-step-line">步骤 {{ i + 1 }}：食材处理</span>
                  <span v-if="recipeDetailPath" class="prep-process-suffix">
                    （<a
                      class="inline-detail-link"
                      :href="recipeDetailPath"
                      target="_blank"
                      rel="noopener noreferrer"
                    >详细请查看菜品详情</a>）
                  </span>
                  <span v-else class="prep-process-suffix muted">（详细请查看菜品详情）</span>
                </template>
                <span v-else class="prep-step-line">步骤 {{ i + 1 }}：{{ row.text }}</span>
              </el-checkbox>
            </div>
            <el-alert
              v-if="currentStep && !(currentStep.aDone && currentStep.bDone)"
              type="info"
              :title="dualConfirmTitle"
              show-icon
              class="mb-alert"
            />
            <div class="footer-actions">
              <el-button @click="markAllPairPrep">全部备齐</el-button>
              <el-button type="primary" :disabled="pairPrepProgress < 100" @click="completeCurrent">我已完成当前步骤</el-button>
              <el-button @click="sendRemind('等等我')">等等我</el-button>
            </div>
          </div>

          <div v-else-if="showPrepMirrorCard" class="immersive-card card mirror-card">
            <h2 class="imm-title">沉浸式做菜模式</h2>
            <h3 class="imm-sub">2. 备菜环节（同步查看）- {{ store.session.dishName }}</h3>
            <p class="imm-hint">以下为备菜方实时进度。请确认清单全部完成后，与对方一同点击「我已完成当前步骤」。</p>
            <el-progress :percentage="pairMirrorPrepProgress" />
            <div class="checklist">
              <el-checkbox
                v-for="(row, i) in prepMirrorRows"
                :key="`m-${row.key}`"
                disabled
                :model-value="mirrorPrepChecksPadded[i]"
              >
                <template v-if="row.isProcess">
                  <span class="prep-step-line">步骤 {{ i + 1 }}：食材处理</span>
                  <span v-if="recipeDetailPath" class="prep-process-suffix">
                    （<a
                      class="inline-detail-link"
                      :href="recipeDetailPath"
                      target="_blank"
                      rel="noopener noreferrer"
                    >详细请查看菜品详情</a>）
                  </span>
                  <span v-else class="prep-process-suffix muted">（详细请查看菜品详情）</span>
                </template>
                <span v-else class="prep-step-line">步骤 {{ i + 1 }}：{{ row.text }}</span>
              </el-checkbox>
            </div>
            <el-alert
              v-if="currentStep && !(currentStep.aDone && currentStep.bDone)"
              type="info"
              :title="dualConfirmTitle"
              show-icon
              class="mb-alert"
            />
            <div class="footer-actions">
              <el-button type="primary" :disabled="pairMirrorPrepProgress < 100" @click="completeCurrent">我已完成当前步骤</el-button>
              <el-button @click="sendRemind('等等我')">等等我</el-button>
            </div>
          </div>

          <!-- 烹饪：仅做菜方操作；备菜方只读同步 -->
          <div v-else-if="showCookOperatorCard" class="immersive-card card">
            <h2 class="imm-title">沉浸式做菜模式</h2>
            <h3 class="imm-sub">3. 做菜环节 - {{ store.session.dishName }}</h3>
            <p class="imm-hint">勾选会实时同步给对方；双方均点击「我已完成当前步骤」后一起进入下一环节。</p>
            <el-progress :percentage="pairCookProgress" />
            <div v-if="pairCurrentCookStepText" class="step-box">
              <div class="step-title">
                当前步骤 {{ Math.min(pairCurrentCookStepIndex + 1, Math.max(pairCookStepList.length, 1)) }} /
                {{ pairCookStepList.length || 1 }}
              </div>
              <div class="step-content">{{ pairCurrentCookStepText }}</div>
            </div>
            <div v-else-if="!pairCookStepList.length" class="step-box muted-box">
              <div class="step-content">本菜暂无结构化步骤，请通过上方「查看菜谱详情」对照操作。</div>
            </div>
            <div v-if="pairCookStepList.length" class="checklist">
              <el-checkbox
                v-for="(step, i) in pairCookStepList"
                :key="`cook-step-${i}`"
                v-model="pairCookStepChecks[i]"
              >
                步骤 {{ i + 1 }}：{{ step }}
              </el-checkbox>
            </div>
            <el-alert
              v-if="currentStep && !(currentStep.aDone && currentStep.bDone)"
              type="info"
              :title="dualConfirmTitle"
              show-icon
              class="mb-alert"
            />
            <div class="footer-actions">
              <el-button
                @click="completePairCookTickOne"
                :disabled="pairCookStepList.length === 0 || !pairCurrentCookStepText"
              >
                完成当前步骤
              </el-button>
              <el-button type="primary" :disabled="pairCookProgress < 100" @click="completeCurrent">我已完成当前步骤</el-button>
              <el-button @click="sendRemind('等等我')">等等我</el-button>
            </div>
          </div>

          <div v-else-if="showCookMirrorCard" class="immersive-card card mirror-card">
            <h2 class="imm-title">沉浸式做菜模式</h2>
            <h3 class="imm-sub">3. 做菜环节（同步查看）- {{ store.session.dishName }}</h3>
            <p class="imm-hint">以下为做菜方实时进度。请确认步骤全部完成后，与对方一同点击「我已完成当前步骤」。</p>
            <el-progress :percentage="pairMirrorCookProgress" />
            <div v-if="mirrorCookCurrentText" class="step-box">
              <div class="step-title">
                当前步骤 {{ mirrorCookCurrentIndexDisplay }} / {{ pairCookStepList.length || 1 }}
              </div>
              <div class="step-content">{{ mirrorCookCurrentText }}</div>
            </div>
            <div v-else-if="!pairCookStepList.length" class="step-box muted-box">
              <div class="step-content">本菜暂无结构化步骤，请通过上方「查看菜谱详情」对照操作。</div>
            </div>
            <div v-if="pairCookStepList.length" class="checklist">
              <el-checkbox
                v-for="(step, i) in pairCookStepList"
                :key="`mc-${i}`"
                disabled
                :model-value="mirrorCookChecksPadded[i]"
              >
                步骤 {{ i + 1 }}：{{ step }}
              </el-checkbox>
            </div>
            <el-alert
              v-if="currentStep && !(currentStep.aDone && currentStep.bDone)"
              type="info"
              :title="dualConfirmTitle"
              show-icon
              class="mb-alert"
            />
            <div class="footer-actions">
              <el-button type="primary" :disabled="pairMirrorCookProgress < 100" @click="completeCurrent">我已完成当前步骤</el-button>
              <el-button @click="sendRemind('等等我')">等等我</el-button>
            </div>
          </div>

          <template v-else>
            <el-alert
              v-if="currentStep && !(currentStep.aDone && currentStep.bDone)"
              type="info"
              :title="dualConfirmTitle"
              show-icon
              class="mb-alert"
            />
            <div v-if="showOuterStepActions" class="actions">
              <el-button type="primary" @click="completeCurrent">我已完成当前步骤</el-button>
              <el-button @click="sendRemind('等等我')">等等我</el-button>
            </div>
          </template>
        </template>

        <!-- 展示阶段 -->
        <div v-if="inShowcase" class="showcase-card">
          <el-alert type="success" :closable="false" show-icon title="亲密度 +10" description="已进入展示阶段，亲密度已写入关系（每道菜仅计一次）。" />
          <p v-if="store.session.pairIntimacyExp != null" class="intimacy-line">
            当前亲密度经验：{{ store.session.pairIntimacyExp }}（等级 {{ store.session.pairIntimacyLevel ?? '-' }}）
          </p>
          <el-input v-model="showcaseComment" type="textarea" :rows="2" maxlength="500" show-word-limit placeholder="可选：一句感想（极简审核：禁 HTML）" />
          <el-input v-model="showcasePhotoUrl" class="mt8" placeholder="可选：成品图 URL" maxlength="2000" />
          <div class="showcase-actions">
            <el-button v-if="!showcaseSavedOnce" type="primary" @click="onShowcaseSave">保存展示留言</el-button>
            <el-button
              v-if="hasNextDishInCart"
              type="primary"
              plain
              :disabled="!canFinishSession || nextDishLoading"
              :loading="nextDishLoading"
              @click="onNextDish"
            >
              下一道菜（还剩 {{ remainingCartCount }} 道）
            </el-button>
            <el-button type="success" :disabled="!canFinishSession" @click="finish">结束本次（回完成页）</el-button>
          </div>
        </div>

        <div v-else-if="groceryDone && canFinishAllSteps && !inShowcase" class="enter-showcase">
          <el-button type="primary" size="large" @click="onEnterShowcase">进入展示阶段</el-button>
        </div>
      </div>
    </el-card>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { ElMessage, ElNotification } from 'element-plus'
import { useRouter } from 'vue-router'
import { setPairNavUnlockOnce } from '../router'
import { useAuthStore } from '../stores/auth'
import { usePairCookStore } from '../stores/pairCook'
import { useRecipesStore } from '../stores/recipes'
import { cleanStepText, extractPrepItemsFromContent, extractStepsFromContent } from '../utils/recipeCookText'

const ROLE_LABEL = { prep: '备菜', cook: '做菜', collab: '合作' }

const router = useRouter()
const authStore = useAuthStore()
const store = usePairCookStore()
const recipesStore = useRecipesStore()

const newShopItem = ref('')
const localList = ref([])
const showcaseComment = ref('')
const showcasePhotoUrl = ref('')
const showcaseSavedOnce = ref(false)
const nextDishLoading = ref(false)

/** 已处理的会话事件 id，用于「这次听我的」里程碑弹窗只对新事件触发 */
let maxPairSessionEventIdHandled = 0

function initListenCardMilestoneWatermark() {
  const evs = store.session?.events || []
  maxPairSessionEventIdHandled = evs.reduce((m, e) => Math.max(m, Number(e.id) || 0), 0)
}

function drainPairListenCardMilestones() {
  const evs = store.session?.events || []
  if (!evs.length) return
  const sorted = [...evs]
    .filter((e) => (Number(e.id) || 0) > maxPairSessionEventIdHandled)
    .sort((a, b) => (Number(a.id) || 0) - (Number(b.id) || 0))
  for (const e of sorted) {
    if (e.eventType === 'pair_listen_to_me_milestone') {
      ElNotification({
        title: '恭喜',
        message: '恭喜您获得「这次听我的卡」',
        type: 'success',
        duration: 7000,
        position: 'bottom-right'
      })
    }
    maxPairSessionEventIdHandled = Math.max(maxPairSessionEventIdHandled, Number(e.id) || 0)
  }
}

/** 双人备菜/烹饪：本地勾选（与沉浸式单人模式一致），与服务器「双确认」并行 */
const newPairPrepItem = ref('')
const pairPrepManual = ref([])
const pairPrepChecks = ref([])
const pairCookStepChecks = ref([])

/** 采购已完成：以 DB 为准；若 raw 合并异常，同会话内出现过「下一道菜」则整场不再显示采购 */
const groceryDone = computed(() => {
  const s = store.session
  if (!s) return false
  if (Number(s.pairGroceryDone) === 1) return true
  const evs = Array.isArray(s.events) ? s.events : []
  return evs.some((e) => e && e.eventType === 'pair_next_dish')
})
const inShowcase = computed(() => Number(store.session?.pairInShowcase) === 1)

const roleSummary = computed(() => {
  const s = store.session
  if (!s?.rolePickUserA || !s?.rolePickUserB || !s.userAId || !s.userBId) return ''
  const uid = Number(authStore.user?.id)
  const isA = Number(s.userAId) === uid
  const mine = isA ? s.rolePickUserA : s.rolePickUserB
  const theirs = isA ? s.rolePickUserB : s.rolePickUserA
  return `我「${ROLE_LABEL[mine] || mine}」 · 对方「${ROLE_LABEL[theirs] || theirs}」`
})

const currentStep = computed(() => {
  if (!store.session?.steps?.length) return null
  return store.session.steps.find((step) => step.stepNo === store.session.currentStepNo) || null
})

const sessionRecipe = computed(() => {
  const id = store.session?.dishId
  if (!id || !recipesStore.allRecipes?.length) return null
  return recipesStore.allRecipes.find((x) => String(x.id) === String(id)) || null
})

const pairBasePrepIngredients = computed(() => {
  const r = sessionRecipe.value
  if (!r) return []
  const explicit = (r.ingredients || []).filter(Boolean)
  if (explicit.length) return explicit.map((x) => String(x))
  return extractPrepItemsFromContent(r.content || '')
})

const macroStepName = computed(() => String(currentStep.value?.stepName || ''))

const prepMacroActive = computed(() => groceryDone.value && !inShowcase.value && macroStepName.value === '备菜')
const cookMacroActive = computed(() => groceryDone.value && !inShowcase.value && macroStepName.value === '烹饪')

const myPairRole = computed(() => {
  const s = store.session
  if (!s?.rolePickUserA || !s?.rolePickUserB || !s.userAId || !s.userBId) return null
  const uid = Number(authStore.user?.id)
  const isA = Number(s.userAId) === uid
  return isA ? s.rolePickUserA : s.rolePickUserB
})

const prepCookSplit = computed(() => {
  const s = store.session
  if (!s?.rolePickUserA || !s?.rolePickUserB) return false
  const ra = s.rolePickUserA
  const rb = s.rolePickUserB
  return (ra === 'prep' && rb === 'cook') || (ra === 'cook' && rb === 'prep')
})

/** 分工为备菜+做菜时：备菜方操作备菜界面；做菜方只看同步。协作模式双方都可操作备菜/做菜界面 */
const showPrepOperatorCard = computed(
  () =>
    prepMacroActive.value &&
    (!prepCookSplit.value || myPairRole.value === 'prep' || myPairRole.value === 'collab')
)
const showPrepMirrorCard = computed(
  () => prepMacroActive.value && prepCookSplit.value && myPairRole.value === 'cook'
)

const showCookOperatorCard = computed(
  () =>
    cookMacroActive.value &&
    (!prepCookSplit.value || myPairRole.value === 'cook' || myPairRole.value === 'collab')
)
const showCookMirrorCard = computed(
  () => cookMacroActive.value && prepCookSplit.value && myPairRole.value === 'prep'
)

const dualConfirmTitle = computed(() => {
  const st = currentStep.value
  const s = store.session
  if (!st || !s?.userAId) return '请与对方一同确认后进入下一环节'
  const uid = Number(authStore.user?.id)
  const isA = Number(s.userAId) === uid
  const mineDone = isA ? st.aDone : st.bDone
  const theirsDone = isA ? st.bDone : st.aDone
  return `双方均点击「我已完成当前步骤」后将一起进入下一环节。你：${mineDone ? '已确认' : '未确认'} · 对方：${theirsDone ? '已确认' : '未确认'}`
})

/** 备菜清单：原料与补充项在前，「食材处理」为最后一步 */
const prepOperatorRows = computed(() => {
  const rows = []
  pairBasePrepIngredients.value.forEach((t, i) => {
    rows.push({ key: `ing-${i}-${String(t).slice(0, 24)}`, isProcess: false, text: t })
  })
  pairPrepManual.value.forEach((t, j) => {
    rows.push({ key: `man-${j}-${String(t).slice(0, 24)}`, isProcess: false, text: t })
  })
  rows.push({ key: '__proc__', isProcess: true })
  return rows
})

const mirrorPrepManualList = computed(() => store.session?.pairImmersiveSync?.prep?.manual || [])

const prepMirrorRows = computed(() => {
  const rows = []
  pairBasePrepIngredients.value.forEach((t, i) => {
    rows.push({ key: `m-ing-${i}`, isProcess: false, text: t })
  })
  mirrorPrepManualList.value.forEach((t, j) => {
    rows.push({ key: `m-man-${j}`, isProcess: false, text: t })
  })
  rows.push({ key: '__proc__', isProcess: true })
  return rows
})

const mirrorPrepChecksPadded = computed(() => {
  const n = prepMirrorRows.value.length
  if (!n) return []
  const raw = store.session?.pairImmersiveSync?.prep?.checks || []
  const arr = raw.map(Boolean)
  while (arr.length < n) arr.push(false)
  return arr.slice(0, n)
})

const pairMirrorPrepProgress = computed(() => {
  const checks = mirrorPrepChecksPadded.value
  if (!checks.length) return 100
  return Math.round((checks.filter(Boolean).length / checks.length) * 100)
})

const mirrorCookChecksPadded = computed(() => {
  const list = pairCookStepList.value
  const n = list.length
  if (!n) return []
  const raw = store.session?.pairImmersiveSync?.cook?.checks || []
  const arr = raw.map(Boolean)
  while (arr.length < n) arr.push(false)
  return arr.slice(0, n)
})

const pairMirrorCookProgress = computed(() => {
  const list = pairCookStepList.value
  if (!list.length) return 100
  const checks = mirrorCookChecksPadded.value
  if (!checks.length) return 0
  return Math.round((checks.filter(Boolean).length / list.length) * 100)
})

const mirrorCookFirstIncomplete = computed(() => {
  const checks = mirrorCookChecksPadded.value
  const idx = checks.findIndex((x) => !x)
  return idx === -1 ? checks.length : idx
})

const mirrorCookCurrentText = computed(() => {
  const list = pairCookStepList.value
  if (!list.length) return ''
  const idx = mirrorCookFirstIncomplete.value
  if (idx >= list.length) return list[list.length - 1] || ''
  return list[idx] || ''
})

const mirrorCookCurrentIndexDisplay = computed(() => {
  const list = pairCookStepList.value
  if (!list.length) return 1
  const idx = mirrorCookFirstIncomplete.value
  return Math.min(idx + 1, list.length)
})

const recipeDetailPath = computed(() => {
  const id = store.session?.dishId
  if (!id) return ''
  return `/recipes/${encodeURIComponent(id)}`
})

const pairPrepProgress = computed(() => {
  const checks = pairPrepChecks.value
  if (!checks.length) return 100
  return Math.round((checks.filter(Boolean).length / checks.length) * 100)
})

const pairCookStepList = computed(() => {
  const r = sessionRecipe.value
  if (!r) return []
  const explicit = (r.steps || [])
    .map((s) => (typeof s === 'string' ? s : s?.content || ''))
    .map(cleanStepText)
    .filter(Boolean)
  if (explicit.length) return explicit
  return extractStepsFromContent(r.content || '').map(cleanStepText).filter(Boolean)
})

const pairCurrentCookStepIndex = computed(() => {
  const checks = pairCookStepChecks.value
  const list = pairCookStepList.value
  if (!list.length) return 0
  const idx = checks.findIndex((x) => !x)
  return idx === -1 ? list.length : idx
})

const pairCurrentCookStepText = computed(() => {
  const list = pairCookStepList.value
  const i = pairCurrentCookStepIndex.value
  return list[i] || ''
})

const pairCookProgress = computed(() => {
  const list = pairCookStepList.value
  if (!list.length) return 100
  const checks = pairCookStepChecks.value
  if (checks.length !== list.length) return 0
  return Math.round((checks.filter(Boolean).length / list.length) * 100)
})

const canFinishAllSteps = computed(() => {
  if (!store.session?.steps?.length) return false
  return store.session.steps.every((step) => step.aDone && step.bDone)
})

const canFinishSession = computed(() => inShowcase.value)

const pairRecipeCartList = computed(() => {
  const c = store.session?.pairRecipeCart
  return Array.isArray(c) ? c : []
})

/** 选菜栏至少 2 道：当前做完后还可切到下一道（与后端 next-dish 条件一致） */
const hasNextDishInCart = computed(() => pairRecipeCartList.value.length >= 2)

const remainingCartCount = computed(() => Math.max(0, pairRecipeCartList.value.length - 1))

const groceryMergeHint = computed(() => {
  if (groceryDone.value) return ''
  const n = pairRecipeCartList.value.length
  if (n < 2) return ''
  return `选菜栏共 ${n} 道菜，以下为合并后的采购参考（重复项已合并）。`
})

const cookInviteNoResponseUi = computed(() => {
  const s = store.session
  const uid = Number(authStore.user?.id)
  if (!s || s.status !== 'active') return false
  if (Number(s.cookInviteNoResponse) !== 1) return false
  if (Number(s.cookInviteInitiatorId) !== uid) return false
  return true
})

const prepHandoffWaitUi = computed(() => {
  const s = store.session
  const uid = Number(authStore.user?.id)
  if (!s || Number(s.pairPrepCookHandoff) !== 1) return false
  const ra = String(s.rolePickUserA || '')
  const rb = String(s.rolePickUserB || '')
  let cookUid = null
  if (ra === 'prep' && rb === 'cook') cookUid = Number(s.userBId)
  else if (ra === 'cook' && rb === 'prep') cookUid = Number(s.userAId)
  if (cookUid == null) return false
  return uid !== cookUid
})

const showOuterStepActions = computed(() => {
  if (!groceryDone.value || inShowcase.value) return false
  /** 三大步骤均已双确认后，仅保留「进入展示阶段」，不再显示外层「我已完成 / 等等我」 */
  if (canFinishAllSteps.value) return false
  if (store.session?.status !== 'active') return false
  if (
    showPrepOperatorCard.value ||
    showPrepMirrorCard.value ||
    showCookOperatorCard.value ||
    showCookMirrorCard.value
  ) {
    return false
  }
  return true
})

const canMarkGroceryDone = computed(() => {
  if (!localList.value.length) return true
  return localList.value.every((x) => x.checked)
})

function parseListFromSession(raw) {
  if (Array.isArray(raw)) return raw
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const a = JSON.parse(raw)
      return Array.isArray(a) ? a : []
    } catch {
      return []
    }
  }
  return []
}

function prepLinesForRecipe(r) {
  if (!r) return []
  const explicit = (r.ingredients || []).filter(Boolean).map((x) => String(x))
  return explicit.length ? explicit : extractPrepItemsFromContent(r.content || '')
}

/** 多道菜时合并选菜栏内各菜采购行，按正文/ingredients 解析后去重 */
function mergedGroceryLinesFromCart() {
  const cart = pairRecipeCartList.value
  const dishIds =
    cart.length > 0
      ? [...new Set(cart.map((c) => String(c.dishId || '').trim()).filter(Boolean))]
      : store.session?.dishId
        ? [String(store.session.dishId)]
        : []
  const seen = new Set()
  const out = []
  for (const did of dishIds) {
    const r = recipesStore.allRecipes.find((x) => String(x.id) === String(did))
    const lines = prepLinesForRecipe(r)
    for (const line of lines) {
      const t = String(line).trim().slice(0, 120)
      if (!t) continue
      const key = t.toLowerCase().replace(/\s+/g, ' ')
      if (seen.has(key)) continue
      seen.add(key)
      out.push(t)
      if (out.length >= 80) return out
    }
  }
  return out
}

/** 采购清单仅持久化 pairShoppingList；空清单时预填（多道菜则合并选菜栏） */
async function seedGroceryFromRecipeIfEmpty() {
  if (!store.session?.sessionId) return
  if (Number(store.session.pairGroceryDone) === 1) return
  const evs0 = Array.isArray(store.session.events) ? store.session.events : []
  if (evs0.some((e) => e && e.eventType === 'pair_next_dish')) return
  if (localList.value.length > 0) return
  const suggested = mergedGroceryLinesFromCart()
  if (!suggested.length) return
  try {
    const items = suggested.slice(0, 80).map((text, i) => ({
      id: `seed-${Date.now()}-${i}`,
      text: String(text).slice(0, 120),
      checked: false
    }))
    await store.updateShoppingList(items)
    syncLocalListFromSession()
  } catch {
    /* 仍允许手动添加 */
  }
}

function syncLocalListFromSession() {
  const arr = parseListFromSession(store.session?.pairShoppingList)
  localList.value = arr.map((it, i) => ({
    id: String(it.id || `x-${i}`),
    text: String(it.text || ''),
    checked: Boolean(it.checked)
  }))
}

function apiErr(error, fallback) {
  const m = error?.response?.data?.error
  if (m) return String(m)
  if (error?.message) return String(error.message)
  return fallback
}

watch(
  () => [store.session?.sessionId, store.session?.dishId],
  ([id, dish], old) => {
    const prevId = old?.[0]
    const prevDish = old?.[1]
    syncLocalListFromSession()
    showcaseSavedOnce.value = Number(store.session?.pairShowcaseIntimacyDone) === 1
    if (id !== prevId || dish !== prevDish) {
      pairPrepManual.value = []
      pairPrepChecks.value = []
      pairCookStepChecks.value = []
    }
    if (id && id !== prevId) {
      maxPairSessionEventIdHandled = 0
      initListenCardMilestoneWatermark()
    }
    if (id === prevId && prevDish != null && dish != null && dish !== prevDish) {
      showcaseComment.value = ''
      showcasePhotoUrl.value = ''
      showcaseSavedOnce.value = false
    }
  },
  { immediate: true }
)

watch(
  () => store.session?.events,
  () => {
    drainPairListenCardMilestones()
  },
  { deep: true }
)

watch(
  [showPrepOperatorCard, pairBasePrepIngredients, pairPrepManual],
  () => {
    if (!showPrepOperatorCard.value) return
    const n = 1 + pairBasePrepIngredients.value.length + pairPrepManual.value.length
    if (n <= 0) return
    if (pairPrepChecks.value.length !== n) {
      const prev = pairPrepChecks.value
      pairPrepChecks.value = Array.from({ length: n }, (_, i) => Boolean(prev[i]))
    }
  },
  { deep: true, immediate: true }
)

watch(
  [showCookOperatorCard, pairCookStepList],
  () => {
    if (!showCookOperatorCard.value) return
    const list = pairCookStepList.value
    const n = list.length
    if (n === 0) {
      pairCookStepChecks.value = []
      return
    }
    if (pairCookStepChecks.value.length !== n) {
      const prev = pairCookStepChecks.value
      pairCookStepChecks.value = list.map((_, i) => Boolean(prev[i]))
    }
  },
  { immediate: true }
)

let prepSyncTimer = null
let cookSyncTimer = null
let suppressImmersivePush = false

function tryHydratePrepFromServer() {
  if (pairPrepChecks.value.some(Boolean)) return false
  const prep = store.session?.pairImmersiveSync?.prep
  if (!prep || !Array.isArray(prep.checks) || !prep.checks.length) return false
  const base = pairBasePrepIngredients.value.length
  const man = Array.isArray(prep.manual) ? prep.manual : []
  const need = 1 + base + man.length
  if (prep.checks.length !== need) return false
  suppressImmersivePush = true
  pairPrepManual.value = [...man]
  pairPrepChecks.value = prep.checks.map(Boolean)
  nextTick(() => {
    suppressImmersivePush = false
  })
  return true
}

function tryHydrateCookFromServer() {
  if (pairCookStepChecks.value.some(Boolean)) return false
  const ck = store.session?.pairImmersiveSync?.cook
  if (!ck || !Array.isArray(ck.checks) || !ck.checks.length) return false
  const list = pairCookStepList.value
  const n = list.length
  if (!n || ck.checks.length !== n) return false
  suppressImmersivePush = true
  pairCookStepChecks.value = ck.checks.map(Boolean)
  nextTick(() => {
    suppressImmersivePush = false
  })
  return true
}

async function pushPrepImmersiveToServer() {
  if (!store.session?.sessionId || !showPrepOperatorCard.value) return
  if (suppressImmersivePush) return
  try {
    await store.postImmersiveSync({
      prep: { checks: [...pairPrepChecks.value], manual: [...pairPrepManual.value] }
    })
  } catch {
    /* 轮询会再次拉取 */
  }
}

function schedulePrepImmersivePush() {
  if (!showPrepOperatorCard.value || suppressImmersivePush) return
  clearTimeout(prepSyncTimer)
  prepSyncTimer = setTimeout(() => pushPrepImmersiveToServer(), 450)
}

async function pushCookImmersiveToServer() {
  if (!store.session?.sessionId || !showCookOperatorCard.value) return
  if (suppressImmersivePush) return
  try {
    await store.postImmersiveSync({
      cook: { checks: [...pairCookStepChecks.value] }
    })
  } catch {
    /* ignore */
  }
}

function scheduleCookImmersivePush() {
  if (!showCookOperatorCard.value || suppressImmersivePush) return
  clearTimeout(cookSyncTimer)
  cookSyncTimer = setTimeout(() => pushCookImmersiveToServer(), 450)
}

watch(
  () => [
    showPrepOperatorCard.value,
    store.session?.sessionId,
    JSON.stringify(store.session?.pairImmersiveSync?.prep || {})
  ],
  () => {
    if (!showPrepOperatorCard.value) return
    nextTick(() => tryHydratePrepFromServer())
  }
)

watch(
  () => [
    showCookOperatorCard.value,
    store.session?.sessionId,
    JSON.stringify(store.session?.pairImmersiveSync?.cook || {})
  ],
  () => {
    if (!showCookOperatorCard.value) return
    nextTick(() => tryHydrateCookFromServer())
  }
)

watch([pairPrepChecks, pairPrepManual], () => schedulePrepImmersivePush(), { deep: true })

watch(pairCookStepChecks, () => scheduleCookImmersivePush(), { deep: true })

watch(
  () => store.session?.status,
  (st) => {
    if (st === 'cancelled') {
      store.stopSessionPolling()
      store.clearSession()
      setPairNavUnlockOnce()
      router.replace('/')
    }
  }
)

async function persistShoppingList() {
  if (!store.session?.sessionId || groceryDone.value) return
  try {
    await store.updateShoppingList(localList.value)
  } catch (error) {
    ElMessage.error(apiErr(error, '保存失败'))
  }
}

async function addShopItem() {
  const t = String(newShopItem.value || '').trim()
  if (!t) return
  localList.value.push({
    id: `n-${Date.now()}`,
    text: t.slice(0, 120),
    checked: false
  })
  newShopItem.value = ''
  await persistShoppingList()
}

function addPairPrepItem() {
  const t = String(newPairPrepItem.value || '').trim()
  if (!t) return
  pairPrepManual.value = [...pairPrepManual.value, t.slice(0, 120)]
  newPairPrepItem.value = ''
}

function markAllPairPrep() {
  pairPrepChecks.value = pairPrepChecks.value.map(() => true)
}

function completePairCookTickOne() {
  const list = pairCookStepList.value
  if (!list.length) return
  const idx = pairCurrentCookStepIndex.value
  if (idx >= list.length) return
  const next = [...pairCookStepChecks.value]
  if (next[idx] !== undefined) next[idx] = true
  pairCookStepChecks.value = next
}

async function onGrocerySkip() {
  try {
    await store.grocerySkip()
    ElMessage.success('已跳过买菜')
  } catch (error) {
    ElMessage.error(apiErr(error, '操作失败'))
  }
}

async function onGroceryComplete() {
  try {
    await store.groceryComplete()
    ElMessage.success('已进入备菜大步骤')
  } catch (error) {
    ElMessage.error(apiErr(error, '提交失败'))
  }
}

async function onCookInviteRemind() {
  try {
    await store.cookInviteRemind()
    await store.refreshSession()
    ElMessage.success('已再次提醒对方')
  } catch (error) {
    ElMessage.error(error?.response?.data?.error || '提醒失败')
  }
}

async function onCookInviteAbort() {
  try {
    await store.cookInviteAbort()
  } catch (error) {
    ElMessage.error(error?.response?.data?.error || '结束失败')
  }
}

async function completeCurrent() {
  if (!store.session) return
  try {
    await store.completeStep(store.session.currentStepNo)
    ElMessage.success('步骤完成已提交')
  } catch (error) {
    ElMessage.error(error?.response?.data?.error || '提交失败')
  }
}

async function sendRemind(message) {
  try {
    await store.remind(message)
    ElMessage.success('提醒已发送')
  } catch (error) {
    ElMessage.warning(error?.response?.data?.error || '提醒失败')
  }
}

async function onEnterShowcase() {
  try {
    await store.showcaseEnter({})
    ElMessage.success('已进入展示阶段')
  } catch (error) {
    ElMessage.error(error?.response?.data?.error || '进入失败')
  }
}

async function onShowcaseSave() {
  try {
    await store.showcaseEnter({
      comment: showcaseComment.value,
      photoUrl: showcasePhotoUrl.value
    })
    showcaseSavedOnce.value = true
    ElMessage.success('已保存')
  } catch (error) {
    ElMessage.error(error?.response?.data?.error || '保存失败')
  }
}

async function finish() {
  try {
    await store.finish('双人协作完成')
    store.stopSessionPolling()
    router.push('/pair/finish')
  } catch (error) {
    ElMessage.error(error?.response?.data?.error || '结束会话失败')
  }
}

async function onNextDish() {
  if (!hasNextDishInCart.value || nextDishLoading.value) return
  nextDishLoading.value = true
  try {
    await store.advanceNextDish()
    await store.refreshSession()
    syncLocalListFromSession()
    ElMessage.success('已开始下一道菜，采购已在首场完成，直接进入备菜')
  } catch (error) {
    ElMessage.error(apiErr(error, '切换失败'))
  } finally {
    nextDishLoading.value = false
  }
}

onMounted(async () => {
  await recipesStore.loadRecipes()
  await store.refreshSession()
  if (store.session?.status === 'cancelled') {
    store.clearSession()
    setPairNavUnlockOnce()
    router.replace('/')
    return
  }
  if (store.session?.status === 'awaiting_roles' || store.session?.status === 'awaiting_partner_confirm') {
    router.replace('/pair/select')
    return
  }
  syncLocalListFromSession()
  await seedGroceryFromRecipeIfEmpty()
  initListenCardMilestoneWatermark()
  store.startSessionPolling(3000)
})

onUnmounted(() => {
  clearTimeout(prepSyncTimer)
  clearTimeout(cookSyncTimer)
  store.stopSessionPolling()
})
</script>

<style scoped>
.pair-page {
  max-width: 900px;
  margin: 20px auto;
  padding: 0 12px;
  box-sizing: border-box;
  min-width: 0;
}
.pair-page :deep(.el-card) {
  min-width: 0;
  overflow: hidden;
}
.pair-page :deep(.el-card__body) {
  min-width: 0;
  overflow-x: hidden;
}
.title {
  font-size: 18px;
  font-weight: 700;
}
.dish-line {
  font-size: 16px;
  font-weight: 600;
  margin: 0 0 8px;
}
.detail-link {
  display: inline-block;
  margin-bottom: 14px;
  color: #409eff;
  font-size: 14px;
}
.grocery-card {
  margin: 16px 0;
  padding: 14px 16px;
  background: #fafafa;
  border-radius: 12px;
  border: 1px solid #ebeef5;
  min-width: 0;
  max-width: 100%;
  box-sizing: border-box;
  overflow: hidden;
}
.grocery-merge-hint {
  margin: 0 0 8px;
  font-size: 13px;
  color: #409eff;
  line-height: 1.5;
  word-break: break-word;
}
.grocery-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 6px;
}
.grocery-card-head .section-title {
  margin: 0;
}
.grocery-skip-top {
  flex-shrink: 0;
}
.section-title {
  margin: 0 0 8px;
  font-size: 16px;
}
.hint {
  margin: 0 0 10px;
  font-size: 13px;
  color: #909399;
  line-height: 1.5;
  word-break: break-word;
}
.shop-checks {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 12px;
  min-width: 0;
}
.shop-checks :deep(.el-checkbox) {
  width: 100%;
  margin-right: 0;
  align-items: flex-start;
  white-space: normal;
}
.shop-checks :deep(.el-checkbox__label) {
  white-space: normal;
  word-break: break-word;
  line-height: 1.55;
  padding-right: 0;
}
.empty-shop {
  color: #909399;
  font-size: 13px;
  margin: 0 0 10px;
}
.shop-add {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 12px;
  align-items: center;
  min-width: 0;
}
.shop-add-input {
  flex: 1 1 160px;
  min-width: 0;
}
.shop-actions {
  display: flex;
  gap: 10px;
  margin-top: 4px;
}
.actions {
  margin: 14px 0;
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}
.role-line {
  color: #606266;
  font-size: 14px;
}
.step-meta {
  margin: 12px 0 8px;
  font-size: 14px;
  color: #606266;
}
.mb-alert {
  margin: 12px 0;
}
.cook-noresp-alert {
  margin-bottom: 14px;
}
.cook-noresp-btns {
  margin-top: 8px;
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}
.showcase-card {
  margin-top: 20px;
  padding: 16px;
  border: 1px solid #e1f3d8;
  border-radius: 12px;
  background: #f0f9eb;
}
.intimacy-line {
  margin: 10px 0;
  font-size: 14px;
  color: #606266;
}
.showcase-actions {
  margin-top: 12px;
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}
.enter-showcase {
  margin-top: 20px;
  text-align: center;
}
.mt8 {
  margin-top: 8px;
}

.immersive-card {
  margin-top: 18px;
}
.immersive-card.card {
  background: rgba(255, 255, 255, 0.72);
  border-radius: 12px;
  padding: 20px;
  border: 1px solid #ebeef5;
}
.imm-title {
  margin: 0 0 8px;
  font-size: 22px;
  font-weight: 700;
  color: #303133;
}
.imm-sub {
  margin: 0 0 14px;
  font-size: 17px;
  font-weight: 600;
  color: #303133;
}
.prep-adder {
  display: flex;
  gap: 8px;
  margin-top: 14px;
  flex-wrap: wrap;
}
.checklist {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 16px;
}
.check-row {
  line-height: 1.6;
}
.prep-process-row :deep(.el-checkbox__label) {
  white-space: normal;
}
.prep-process-label {
  font-weight: 600;
}
.prep-process-suffix {
  font-size: 14px;
  color: #606266;
}
.prep-process-suffix.muted {
  color: #909399;
}
.inline-detail-link {
  color: #409eff;
  text-decoration: none;
}
.inline-detail-link:hover {
  text-decoration: underline;
}
.step-box {
  margin-top: 16px;
  background: #f0f4f8;
  border-radius: 8px;
  padding: 14px 16px;
}
.step-box.muted-box {
  background: #f5f7fa;
}
.step-title {
  font-weight: 600;
  margin-bottom: 8px;
  font-size: 15px;
}
.step-content {
  white-space: pre-wrap;
  line-height: 1.7;
  font-size: 16px;
  color: #303133;
}
.footer-actions {
  margin-top: 14px;
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}
.imm-hint {
  margin: 0 0 12px;
  font-size: 13px;
  color: #606266;
  line-height: 1.5;
}
.prep-step-line {
  font-size: 14px;
}
.mirror-card {
  border-color: #dcdfe6;
  background: rgba(250, 250, 252, 0.95);
}
</style>
