<template>
  <div class="pair-page">
    <el-card>
      <template #header>
        <div class="title">亲密空间</div>
      </template>

      <p class="subtitle">关系卡片常驻于此；绑定后可查看共同回忆。点击已绑定卡片可定位到下方展示记录。</p>

      <RelationIntimacyCards :groups="groups" @card-click="onCardClick" />

      <el-alert
        v-if="spaceLoadError"
        type="info"
        show-icon
        :closable="false"
        class="bind-hint"
        title="尚未绑定双人关系"
        description="绑定后可查看展示回忆、编辑给对方备注。可先生成绑定码邀请对方完成绑定。"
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

      <div id="pair-showcase-section" class="showcase-section">
        <h3 class="section-title">展示环节 · 共同回忆</h3>
        <p v-if="store.space" class="section-hint">以下为双方在双人做菜展示环节发布的内容（按完成日期）</p>
        <p v-else class="section-hint muted">完成绑定并一起完成双人做菜后，展示内容会出现在这里</p>

        <template v-if="store.space">
          <div class="space">
            <div class="partner-note-block">
              <p class="partner-note-label">给对方备注（推荐菜等场景展示给对方）</p>
              <el-input
                v-model="partnerNoteDraft"
                type="textarea"
                :rows="2"
                maxlength="120"
                show-word-limit
                placeholder="可与绑定时填写的一致，在此修改后会同步到后续推荐"
              />
              <el-button type="primary" size="small" class="partner-note-save" @click="savePartnerNote">
                保存备注
              </el-button>
            </div>
            <p class="card-stock">「这次听我的」卡：{{ store.space.listenToMeCardCount }} 张</p>

            <div v-if="!showcaseList.length" class="empty-showcase">
              <el-empty description="暂无展示记录，完成双人做菜并发布展示后即可在此查看" :image-size="72" />
            </div>
            <div v-else class="showcase-grid">
              <div
                v-for="(m, idx) in showcaseList"
                :id="`showcase-${m.sessionId}`"
                :key="m.sessionId + String(idx)"
                class="showcase-card"
                :class="{ highlight: highlightedSessionId === m.sessionId }"
              >
                <div class="showcase-head">
                  <span class="dish">{{ m.dishName }}</span>
                  <span class="date">{{ formatMomentDate(m.at) }}</span>
                </div>
                <el-image v-if="m.photoUrl" :src="m.photoUrl" fit="cover" class="showcase-img" />
                <p v-if="m.comment" class="showcase-comment">{{ m.comment }}</p>
              </div>
            </div>

            <h3 class="section-title row-with-margin">历史完成记录</h3>
            <el-empty v-if="!store.space.records?.length" description="暂无其它记录" />
            <el-table v-else :data="store.space.records" stripe class="records-table">
              <el-table-column prop="dishName" label="菜品" />
              <el-table-column prop="summary" label="摘要" />
              <el-table-column prop="createdAt" label="时间" />
            </el-table>
          </div>
        </template>
        <el-empty v-else description="绑定双人关系后，将在此汇总你们的展示与记录" :image-size="80" />
      </div>
    </el-card>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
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
const partnerNoteDraft = ref('')
const highlightedSessionId = ref('')
let cooldownTimer = null
const COOLDOWN_MS = 120000
const COOLDOWN_KEY = 'pair-space-invite-cooldown-until'

const showcaseList = computed(() => {
  const raw = store.space?.showcaseMoments
  return Array.isArray(raw) ? raw : []
})

function formatMomentDate(at) {
  if (!at) return ''
  const d = new Date(at)
  if (Number.isNaN(d.getTime())) return ''
  const y = d.getFullYear()
  const mo = String(d.getMonth() + 1).padStart(2, '0')
  const da = String(d.getDate()).padStart(2, '0')
  return `${y}-${mo}-${da}`
}

function onCardClick(card) {
  if (!card.userId) {
    router.push({
      path: '/pair/bind',
      query: { relationType: card.relationType }
    })
    return
  }
  requestAnimationFrame(() => {
    document.getElementById('pair-showcase-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  })
  const first = showcaseList.value[0]
  if (first?.sessionId) {
    window.setTimeout(() => scrollToShowcase(first.sessionId), 280)
  } else {
    ElMessage.info('暂无展示记录，完成双人做菜并发布展示后会显示在这里')
  }
}

function scrollToShowcase(sessionId) {
  highlightedSessionId.value = sessionId
  requestAnimationFrame(() => {
    const el = document.getElementById(`showcase-${sessionId}`)
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    window.setTimeout(() => {
      highlightedSessionId.value = ''
    }, 2400)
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
  partnerNoteDraft.value = store.space?.myPartnerDisplayNote || ''
  groups.value = await fetchPairCardGroups()
}

async function savePartnerNote() {
  if (!store.space) {
    ElMessage.warning('请先完成双人绑定')
    return
  }
  try {
    await pairModeService.patchPartnerDisplayNote({
      partnerNote: String(partnerNoteDraft.value || '').trim().slice(0, 120)
    })
    await load()
    ElMessage.success('备注已保存')
  } catch (error) {
    ElMessage.error(error?.response?.data?.error || '保存失败')
  }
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
.showcase-section {
  margin-top: 8px;
}
.space {
  margin-top: 12px;
}
.top-actions {
  display: flex;
  gap: 10px;
  margin: 4px 0 10px;
}
.countdown-text {
  margin: 8px 0 0;
  color: #909399;
  font-size: 13px;
}

.partner-note-block {
  margin: 12px 0;
  padding: 12px 14px;
  background: rgba(236, 245, 255, 0.55);
  border-radius: 10px;
  border: 1px solid rgba(198, 226, 255, 0.9);
}

.partner-note-label {
  margin: 0 0 8px;
  font-size: 14px;
  color: #606266;
}

.partner-note-save {
  margin-top: 8px;
}

.card-stock {
  font-size: 14px;
  color: #606266;
  margin: 8px 0 4px;
}

.section-title {
  margin: 20px 0 6px;
  font-size: 16px;
  font-weight: 700;
  color: #4a3d4a;
}
.section-title.row-with-margin {
  margin-top: 28px;
}
.section-hint {
  margin: 0 0 12px;
  font-size: 13px;
  color: #909399;
}
.section-hint.muted {
  color: #b4b4b4;
}
.empty-showcase {
  margin: 8px 0 16px;
}
.showcase-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 14px;
  margin-bottom: 8px;
}
.showcase-card {
  border: 1px solid #f2d7e2;
  border-radius: 12px;
  padding: 12px;
  background: #fffafb;
  transition: box-shadow 0.2s ease, border-color 0.2s ease;
}
.showcase-card.highlight {
  border-color: #ff6f9f;
  box-shadow: 0 0 0 2px rgba(255, 111, 159, 0.35);
}
.showcase-head {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-bottom: 8px;
}
.showcase-head .dish {
  font-weight: 600;
  font-size: 15px;
  color: #303133;
}
.showcase-head .date {
  font-size: 12px;
  color: #909399;
}
.showcase-img {
  width: 100%;
  height: 140px;
  border-radius: 8px;
  margin-bottom: 8px;
}
.showcase-comment {
  margin: 0;
  font-size: 13px;
  color: #606266;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-word;
}
.records-table {
  margin-top: 8px;
}
</style>
