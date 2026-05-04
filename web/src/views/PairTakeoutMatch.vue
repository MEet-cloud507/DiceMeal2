<template>
  <div class="takeout-match-page">
    <el-card class="takeout-card">
      <template #header>
        <div class="header-row">
          <span class="title">双人外卖 · 想吃什么</span>
          <el-button text type="primary" @click="$router.push('/pair')">返回双人首页</el-button>
        </div>
      </template>

      <el-skeleton v-if="loading" :rows="6" animated />

      <template v-else-if="loadError">
        <el-alert type="warning" :title="loadError" show-icon :closable="false" />
        <el-button class="mt" type="primary" @click="$router.push('/pair/bind')">去绑定</el-button>
      </template>

      <template v-else>
        <template v-if="!state.result">
          <el-alert
            v-if="state.myConfirmed && !state.partnerConfirmed"
            type="info"
            class="mb"
            title="已提交你的选择，等待对方确认…"
            :closable="false"
            show-icon
          />
          <el-alert
            v-else-if="!state.myConfirmed && state.partnerConfirmed"
            type="warning"
            class="mb"
            title="对方已确认，请尽快完成你的多选并确认"
            :closable="false"
            show-icon
          />

          <h3 class="sub">请勾选你想吃的（可多选）</h3>
          <el-checkbox-group v-model="selected" class="chk-grid" :disabled="submitting">
            <el-checkbox v-for="n in state.names" :key="n" :label="n">{{ n }}</el-checkbox>
          </el-checkbox-group>

          <div class="actions">
            <el-button type="primary" :loading="submitting" :disabled="!canSubmit" @click="onConfirm">
              {{
                state.myConfirmed && !state.partnerConfirmed ? '更新我的选择' : '确认我的选择'
              }}
            </el-button>
            <el-button
              v-if="!state.result && (state.myConfirmed || state.partnerConfirmed)"
              :loading="resetting"
              @click="onResetRound"
            >
              清空本轮（双方重选）
            </el-button>
          </div>
          <p v-if="state.myConfirmed" class="muted">你已确认：{{ (state.myPicks || []).join('、') || '（空）' }}</p>
        </template>

        <template v-else>
          <!-- 成功：以「重合菜名」为主，不用「匹配成功」作标题；失败：明确失败并分列双方全部选择 -->
          <div v-if="takeoutOutcome.mode === 'overlap'" class="result-block result-block--overlap">
            <h3 class="result-heading">双方都选中的菜名</h3>
            <div class="tag-row">
              <el-tag
                v-for="m in takeoutOutcome.matched"
                :key="m"
                type="success"
                size="large"
                effect="dark"
              >
                {{ m }}
              </el-tag>
            </div>
          </div>

          <div v-else class="result-block result-block--fail">
            <h3 class="result-heading result-heading--warn">匹配失败</h3>
            <div class="fail-columns">
              <div class="fail-col">
                <h4>队伍中一方（userA）</h4>
                <ul v-if="takeoutOutcome.picksA.length" class="pick-list">
                  <li v-for="n in takeoutOutcome.picksA" :key="'a-' + n">{{ n }}</li>
                </ul>
                <p v-else class="muted">（未选）</p>
              </div>
              <div class="fail-col">
                <h4>队伍中另一方（userB）</h4>
                <ul v-if="takeoutOutcome.picksB.length" class="pick-list">
                  <li v-for="n in takeoutOutcome.picksB" :key="'b-' + n">{{ n }}</li>
                </ul>
                <p v-else class="muted">（未选）</p>
              </div>
            </div>
          </div>
        </template>
      </template>
    </el-card>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useAuthStore } from '../stores/auth'
import { pairModeService } from '../services/pairMode'

const router = useRouter()
const authStore = useAuthStore()
const loading = ref(true)
const loadError = ref('')
const state = ref({
  names: [],
  myPicks: [],
  myConfirmed: false,
  partnerConfirmed: false,
  result: null
})
const selected = ref([])
const submitting = ref(false)
const resetting = ref(false)
let pollTimer = null

const canSubmit = computed(() => selected.value.length > 0 && !state.value.result)

/** 由 picks 计算重合；兼容服务端未带 matched 或与 ok 不一致的情况 */
const takeoutOutcome = computed(() => {
  const r = state.value.result
  if (!r || typeof r !== 'object') {
    return { mode: 'none', matched: [], picksA: [], picksB: [] }
  }
  const picksA = Array.isArray(r.picksA) ? r.picksA.map((x) => String(x)) : []
  const picksB = Array.isArray(r.picksB) ? r.picksB.map((x) => String(x)) : []
  const setB = new Set(picksB)
  let matched = Array.isArray(r.matched) ? r.matched.map((x) => String(x)) : []
  if (!matched.length && picksA.length && picksB.length) {
    matched = picksA.filter((x) => setB.has(x))
  }
  const overlap = matched.length > 0
  return {
    mode: overlap ? 'overlap' : 'fail',
    matched,
    picksA,
    picksB
  }
})

/** silent：轮询/提交后刷新，不切换 loading，避免整页骨架屏闪烁；且不清空未提交的勾选 */
async function load(opts = {}) {
  const silent = Boolean(opts.silent)
  if (!silent) {
    loading.value = true
  }
  loadError.value = ''
  try {
    const data = await pairModeService.getTakeoutMatchState()
    state.value = {
      names: data.names || [],
      isUserA: data.isUserA,
      myPicks: data.myPicks || [],
      myConfirmed: data.myConfirmed,
      partnerConfirmed: data.partnerConfirmed,
      result: data.result || null
    }
    if (silent) {
      if (data.myConfirmed && Array.isArray(data.myPicks)) {
        selected.value = [...data.myPicks]
      }
    } else {
      selected.value = Array.isArray(data.myPicks) ? [...data.myPicks] : []
    }
  } catch (e) {
    const st = e?.response?.status
    if (st === 401) {
      router.replace({ path: '/login', query: { redirect: '/pair/takeout-match' } })
      return
    }
    if (st === 404) {
      loadError.value =
        '服务端未找到当前账号的双人绑定关系，无法使用外卖匹配。若你已在关系卡片中看到队友，请返回双人首页后重试，或确认已登录同一账号。'
    } else {
      loadError.value = e?.response?.data?.error || '加载失败'
    }
  } finally {
    if (!silent) {
      loading.value = false
    }
  }
}

async function onConfirm() {
  if (!selected.value.length) {
    ElMessage.warning('请至少选择一项')
    return
  }
  submitting.value = true
  try {
    await pairModeService.postTakeoutMatchPicks(selected.value)
    ElMessage.success('已提交')
    await load({ silent: true })
  } catch (e) {
    ElMessage.error(e?.response?.data?.error || '提交失败')
  } finally {
    submitting.value = false
  }
}

async function onResetRound() {
  resetting.value = true
  try {
    await pairModeService.resetTakeoutMatchRound()
    await load()
    ElMessage.success('已清空本轮')
  } catch (e) {
    ElMessage.error(e?.response?.data?.error || '清空失败')
  } finally {
    resetting.value = false
  }
}

onMounted(async () => {
  if (!authStore.isAuthenticated) {
    router.replace({ path: '/login', query: { redirect: '/pair/takeout-match' } })
    return
  }
  await load()
  pollTimer = setInterval(() => {
    if (loadError.value) return
    if (state.value.result) return
    load({ silent: true }).catch(() => {})
  }, 2000)
})

onUnmounted(() => {
  if (pollTimer) clearInterval(pollTimer)
})
</script>

<style scoped>
.takeout-match-page {
  max-width: 920px;
  margin: clamp(8px, 1.5vw, 16px) auto;
  padding: 0 clamp(10px, 2vw, 20px);
  box-sizing: border-box;
}
.takeout-card :deep(.el-card__header) {
  padding: 8px 14px;
}
.takeout-card :deep(.el-card__body) {
  padding: 10px 14px 12px;
}
.header-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.title {
  font-size: 16px;
  font-weight: 700;
  line-height: 1.3;
}
.sub {
  margin: 0 0 6px;
  font-size: 15px;
  line-height: 1.35;
}
.chk-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 10px;
  margin-bottom: 10px;
}
.chk-grid :deep(.el-checkbox) {
  margin-right: 0;
}
.chk-grid :deep(.el-checkbox__label) {
  font-size: 15px;
  padding-left: 6px;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 6px;
}
.muted {
  font-size: 13px;
  color: #909399;
  margin-top: 4px;
}
.mb {
  margin-bottom: 8px;
}
.mt {
  margin-top: 12px;
}
.tag-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 8px;
  justify-content: flex-start;
  row-gap: 6px;
}
.tag-row :deep(.el-tag) {
  font-size: 16px;
  font-weight: 600;
  padding: 8px 14px;
  height: auto;
  line-height: 1.35;
}
.fail-columns {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px 14px;
  text-align: left;
  max-width: 640px;
  margin: 0 auto;
}
@media (max-width: 600px) {
  .fail-columns {
    grid-template-columns: 1fr;
  }
}
.fail-col h4 {
  margin: 0 0 4px;
  font-size: 14px;
  line-height: 1.3;
}
.fail-col p {
  margin: 0;
  font-size: 15px;
  color: #606266;
  line-height: 1.45;
}
.result-block {
  margin-top: 2px;
  padding: 6px 0 4px;
}
.result-heading {
  margin: 0 0 6px;
  font-size: 16px;
  font-weight: 700;
  line-height: 1.3;
  color: #303133;
}
.result-heading--warn {
  color: #b88230;
}
.pick-list {
  margin: 0;
  padding-left: 1.15em;
  font-size: 15px;
  color: #606266;
  line-height: 1.45;
}
.pick-list li {
  margin: 0 0 2px;
}
</style>
