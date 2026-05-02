<template>
  <div class="pair-page">
    <el-card>
      <template #header>
        <div class="title">P3 双人分工</div>
      </template>
      <el-skeleton v-if="loading" :rows="4" animated />
      <template v-else-if="store.session && showRoleUi">
        <div class="grid">
          <section class="panel">
            <h4 class="panel-title">我</h4>
            <div class="role-btns">
              <el-button
                :disabled="prepDisabled"
                :type="myPick === 'prep' ? 'primary' : 'default'"
                @click="pick('prep')"
              >
                备菜
              </el-button>
              <el-button
                :disabled="cookDisabled"
                :type="myPick === 'cook' ? 'primary' : 'default'"
                @click="pick('cook')"
              >
                做菜
              </el-button>
              <el-button
                :type="myPick === 'collab' ? 'primary' : 'default'"
                @click="pick('collab')"
              >
                合作
              </el-button>
            </div>
          </section>
          <section class="panel">
            <h4 class="panel-title">对方</h4>
            <el-tag v-if="!partnerPick" type="info" size="large">未选</el-tag>
            <el-tag v-else type="success" size="large">{{ roleLabel(partnerPick) }}</el-tag>
          </section>
        </div>

        <el-alert
          v-if="store.session.status === 'awaiting_partner_confirm' && countdownLine"
          :title="countdownLine"
          type="warning"
          :closable="false"
          class="countdown-alert"
        />

        <el-button
          v-if="store.session.status === 'awaiting_roles'"
          class="confirm"
          type="primary"
          :disabled="!canFirstConfirm || confirming"
          :loading="confirming"
          @click="confirmFirst"
        >
          发起确认（对方 60 秒内需确认）
        </el-button>
        <el-button
          v-else-if="store.session.status === 'awaiting_partner_confirm' && !isInitiator"
          class="confirm"
          type="primary"
          :disabled="remainingSec <= 0 || confirming"
          :loading="confirming"
          @click="confirmSecond"
        >
          确认进入做菜环节
        </el-button>
      </template>
      <el-alert v-else type="error" title="无法开始会话，请检查是否已绑定双人关系" show-icon />
    </el-card>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { useRouter } from 'vue-router'
import { setPairNavUnlockOnce } from '../router'
import { useAuthStore } from '../stores/auth'
import { usePairCookStore } from '../stores/pairCook'

const ROLE_LABEL = { prep: '备菜', cook: '做菜', collab: '合作' }

const router = useRouter()
const authStore = useAuthStore()
const store = usePairCookStore()
const loading = ref(true)
const remainingSec = ref(0)
const confirming = ref(false)

let pollTimer = null
let tickTimer = null

const uid = computed(() => Number(authStore.user?.id))

const showRoleUi = computed(() => {
  const s = store.session
  if (!s) return false
  return s.status === 'awaiting_roles' || s.status === 'awaiting_partner_confirm'
})

const isUserA = computed(() => {
  if (!store.session?.userAId) return false
  return Number(store.session.userAId) === uid.value
})

const myPick = computed(() => {
  if (!store.session) return null
  return isUserA.value ? store.session.rolePickUserA : store.session.rolePickUserB
})

const partnerPick = computed(() => {
  if (!store.session) return null
  return isUserA.value ? store.session.rolePickUserB : store.session.rolePickUserA
})

const prepDisabled = computed(() => partnerPick.value === 'prep')
const cookDisabled = computed(() => partnerPick.value === 'cook')

const canFirstConfirm = computed(() => {
  if (!myPick.value || !partnerPick.value) return false
  if (myPick.value === 'prep' && partnerPick.value === 'prep') return false
  if (myPick.value === 'cook' && partnerPick.value === 'cook') return false
  return true
})

const isInitiator = computed(() => {
  const id = store.session?.partnerConfirmInitiatorId
  if (id == null) return false
  return Number(id) === uid.value
})

function roleLabel(role) {
  return ROLE_LABEL[role] || role
}

function updateCountdown() {
  const exp = store.session?.partnerConfirmExpiresAt
  if (!exp || store.session?.status !== 'awaiting_partner_confirm') {
    remainingSec.value = 0
    return
  }
  const ms = new Date(exp).getTime() - Date.now()
  remainingSec.value = Math.max(0, Math.ceil(ms / 1000))
}

const countdownLine = computed(() => {
  if (store.session?.status !== 'awaiting_partner_confirm') return ''
  if (remainingSec.value <= 0) return '已超时'
  const sec = `剩余 ${remainingSec.value}s`
  return isInitiator.value ? `等待对方确认 · ${sec}` : `请确认进入做菜 · ${sec}`
})

async function pick(role) {
  try {
    await store.pickSessionRole(role)
  } catch (error) {
    ElMessage.error(error?.response?.data?.error || '选择失败')
  }
}

function exitPairFlowToHome(message) {
  store.clearSession()
  store.stopSessionPolling()
  ElMessage.warning(message)
  setPairNavUnlockOnce()
  router.push('/')
}

async function syncSession() {
  if (!store.session?.sessionId) return
  try {
    await store.refreshSession()
  } catch (error) {
    const status = error?.response?.status
    if (status === 404) {
      store.clearSession()
    }
    return
  }
  const s = store.session
  if (!s) return
  if (s.status === 'active') {
    store.stopSessionPolling()
    router.push('/pair/recipes')
    return
  }
  if (s.status === 'expired') {
    exitPairFlowToHome('对方未在 60 秒内确认，双人流程已结束')
    return
  }
  updateCountdown()
}

async function confirmFirst() {
  if (confirming.value) return
  confirming.value = true
  try {
    await store.confirmSessionRoles()
    updateCountdown()
    ElMessage.success('已发起，等待对方确认')
  } catch (error) {
    ElMessage.error(error?.response?.data?.error || '确认失败')
  } finally {
    confirming.value = false
  }
}

async function confirmSecond() {
  if (confirming.value) return
  confirming.value = true
  try {
    await store.confirmSessionRoles()
    store.stopSessionPolling()
    ElMessage.success('分工已确认，请在本场菜谱中协作选菜')
    router.push('/pair/recipes')
  } catch (error) {
    const msg = error?.response?.data?.error || '确认失败'
    if (error?.response?.status === 410) {
      exitPairFlowToHome(msg)
      return
    }
    ElMessage.error(msg)
  } finally {
    confirming.value = false
  }
}

onMounted(async () => {
  loading.value = true
  try {
    // 直接走创建/加入会话：由服务端合并 awaiting 中的会话；不要用本地旧 sessionId 先 refresh，
    // 否则会拿到仍为 active 的历史会话并跳转到做菜页，导致分工页被跳过。
    await store.createSession()
    if (store.session?.status === 'active') {
      router.replace('/pair/recipes')
      loading.value = false
      return
    }
  } catch (error) {
    ElMessage.error(error?.response?.data?.error || '创建会话失败')
    store.clearSession()
    loading.value = false
    return
  }
  loading.value = false
  updateCountdown()
  pollTimer = setInterval(() => {
    syncSession().catch(() => {})
  }, 2000)
  tickTimer = setInterval(() => {
    updateCountdown()
    if (store.session?.status === 'awaiting_partner_confirm' && remainingSec.value <= 0) {
      syncSession().catch(() => {})
    }
  }, 1000)
})

onUnmounted(() => {
  if (pollTimer) clearInterval(pollTimer)
  if (tickTimer) clearInterval(tickTimer)
})
</script>

<style scoped>
.pair-page {
  max-width: 720px;
  margin: 20px auto;
}
.title {
  font-size: 18px;
  font-weight: 700;
}
.grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
  margin-bottom: 16px;
}
@media (max-width: 640px) {
  .grid {
    grid-template-columns: 1fr;
  }
}
.panel {
  border: 1px solid #ebeef5;
  border-radius: 8px;
  padding: 14px;
}
.panel-title {
  margin: 0 0 10px;
  font-size: 15px;
}
.role-btns {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.countdown-alert {
  margin: 12px 0;
}
.confirm {
  width: 100%;
}
</style>
