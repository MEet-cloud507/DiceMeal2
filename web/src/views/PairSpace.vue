<template>
  <div class="pair-page">
    <el-card>
      <template #header>
        <div class="title">亲密空间</div>
      </template>

      <p class="subtitle">关系卡片常驻于此。点击已绑定的卡片可进入与 Ta 的专属动态页（展示环节内容）。</p>

      <RelationIntimacyCards :groups="groups" @card-click="onCardClick" />

      <el-alert
        v-if="spaceLoadError"
        type="info"
        show-icon
        :closable="false"
        class="bind-hint"
        title="尚未绑定双人关系"
        description="绑定后可进入专属动态页。可先生成绑定码邀请对方完成绑定。"
      />

      <div class="top-actions">
        <el-button @click="load">刷新数据</el-button>
        <el-button type="primary" :disabled="cooldownSeconds > 0" @click="generateInviteCode">
          {{ cooldownSeconds > 0 ? `请等待 ${cooldownSeconds}s` : '随机生成绑定码' }}
        </el-button>
      </div>
      <el-alert
        v-if="inviteCode"
        type="success"
        show-icon
        :title="`绑定码：${inviteCode}`"
      />
      <p v-if="cooldownSeconds > 0" class="countdown-text">
        绑定码冷却中，{{ cooldownSeconds }} 秒后可再次生成
      </p>
    </el-card>
  </div>
</template>

<script setup>
import { onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { usePairCookStore } from '../stores/pairCook'
import { pairModeService } from '../services/pairMode'
import { fetchPairCardGroups } from '../composables/usePairRelationCards'
import RelationIntimacyCards from '../components/pair/RelationIntimacyCards.vue'

const store = usePairCookStore()
const router = useRouter()
const groups = ref([])
const inviteCode = ref('')
const cooldownSeconds = ref(0)
const spaceLoadError = ref(false)
let cooldownTimer = null
const COOLDOWN_MS = 120000
const COOLDOWN_KEY = 'pair-space-invite-cooldown-until'

function onCardClick(card) {
  if (!card.userId) {
    router.push({
      path: '/pair/bind',
      query: { relationType: card.relationType }
    })
    return
  }
  router.push({
    path: '/pair/intimacy',
    query: {
      slot: card.slotId,
      r: card.remark || '',
      n: card.username || ''
    }
  })
}

async function load() {
  spaceLoadError.value = false
  try {
    await store.loadSpace()
  } catch (error) {
    ElMessage.error(error?.response?.data?.error || '加载失败')
  }
  spaceLoadError.value = !store.space
  groups.value = await fetchPairCardGroups()
}

async function generateInviteCode() {
  if (cooldownSeconds.value > 0) return
  try {
    const invite = await pairModeService.invite()
    inviteCode.value = invite.inviteCode
    const until = Date.now() + COOLDOWN_MS
    localStorage.setItem(COOLDOWN_KEY, String(until))
    startCooldown()
    ElMessage.success('绑定码已生成')
  } catch (error) {
    ElMessage.error(error?.response?.data?.error || '生成绑定码失败')
  }
}

function startCooldown() {
  if (cooldownTimer) {
    clearInterval(cooldownTimer)
    cooldownTimer = null
  }
  const tick = () => {
    const until = Number(localStorage.getItem(COOLDOWN_KEY) || 0)
    const left = Math.max(0, Math.ceil((until - Date.now()) / 1000))
    cooldownSeconds.value = left
    if (left <= 0 && cooldownTimer) {
      clearInterval(cooldownTimer)
      cooldownTimer = null
    }
  }
  tick()
  if (cooldownSeconds.value > 0) {
    cooldownTimer = setInterval(tick, 1000)
  }
}

onMounted(async () => {
  await load()
  startCooldown()
})

onUnmounted(() => {
  if (cooldownTimer) clearInterval(cooldownTimer)
})
</script>

<style scoped>
.pair-page {
  max-width: 980px;
  margin: 20px auto;
}
.title {
  font-size: 18px;
  font-weight: 700;
}
.subtitle {
  margin: 0 0 14px;
  font-size: 13px;
  color: #909399;
}
.bind-hint {
  margin: 12px 0 14px;
}
.top-actions {
  display: flex;
  gap: 10px;
  margin: 16px 0 10px;
}
.countdown-text {
  margin: 8px 0 0;
  color: #909399;
  font-size: 13px;
}
</style>
