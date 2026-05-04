<template>
  <div class="moments-page">
    <header class="moments-header">
      <el-button class="back-btn" text type="primary" @click="goBack">
        <el-icon><ArrowLeft /></el-icon>
      </el-button>
      <h1 class="moments-title">{{ pageTitle }}</h1>
    </header>

    <main
      class="moments-body"
      :class="{ 'moments-body--empty': !loading && !moments.length }"
    >
      <el-skeleton v-if="loading" :rows="5" animated />
      <template v-else>
        <el-empty
          v-if="!moments.length"
          class="moments-empty"
          description="暂无展示内容，完成双人做菜并在展示环节发布后即可查看"
        />
        <article v-for="m in moments" :key="m.sessionId" class="moment">
          <div class="avatar">{{ partnerInitial }}</div>
          <div class="moment-main">
            <div class="nick-row">
              <span class="nick">{{ partnerDisplayName }}</span>
            </div>
            <p class="dish-line">{{ m.dishName }}</p>
            <p v-if="m.comment" class="text">{{ m.comment }}</p>
            <div v-if="m.photoUrl" class="photo-wrap">
              <el-image :src="m.photoUrl" fit="cover" class="photo-one" />
            </div>
            <div class="meta">{{ formatWeChatTime(m.at) }}</div>
          </div>
        </article>
      </template>
    </main>
  </div>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowLeft } from '@element-plus/icons-vue'
import { pairModeService } from '../services/pairMode'

const route = useRoute()
const router = useRouter()
const loading = ref(true)
const feed = ref(null)

const slotId = computed(() => String(route.query.slot || '').trim())
const queryRemark = computed(() => String(route.query.r || '').trim())
const queryName = computed(() => String(route.query.n || '').trim())

const moments = computed(() => {
  const list = feed.value?.showcaseMoments
  return Array.isArray(list) ? list : []
})

const partnerDisplayName = computed(() => {
  const q = queryRemark.value || queryName.value
  if (q) return q
  const r = String(feed.value?.partnerRemark || '').trim()
  const n = String(feed.value?.partnerUsername || '').trim()
  return r || n || 'Ta'
})

const partnerInitial = computed(() => {
  const s = partnerDisplayName.value || 'T'
  return s.slice(0, 1)
})

const pageTitle = computed(() => {
  const ta = partnerDisplayName.value
  return `我和${ta}的亲密空间`
})

function goBack() {
  router.push('/pair/space')
}

function formatWeChatTime(at) {
  if (!at) return ''
  const d = new Date(at)
  if (Number.isNaN(d.getTime())) return ''
  const now = new Date()
  const y = d.getFullYear()
  const mo = d.getMonth()
  const da = d.getDate()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const thatDay = new Date(y, mo, da).getTime()
  const diffDays = Math.round((today - thatDay) / (24 * 60 * 60 * 1000))
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  if (diffDays === 0) return `${hh}:${mm}`
  if (diffDays === 1) return `昨天 ${hh}:${mm}`
  if (diffDays === 2) return `前天 ${hh}:${mm}`
  if (d.getFullYear() === now.getFullYear()) {
    return `${mo + 1}月${da}日 ${hh}:${mm}`
  }
  return `${y}年${mo + 1}月${da}日`
}

async function loadFeed() {
  if (!slotId.value) {
    router.replace('/pair/space')
    return
  }
  loading.value = true
  try {
    feed.value = await pairModeService.getIntimacyFeed(slotId.value)
  } catch {
    feed.value = { showcaseMoments: [], partnerUsername: '', partnerRemark: '' }
  } finally {
    loading.value = false
  }
}

onMounted(loadFeed)
watch(
  () => route.query.slot,
  () => {
    loadFeed()
  }
)
</script>

<style scoped>
.moments-page {
  width: 100%;
  max-width: 100%;
  margin: 0 auto;
  min-height: 100vh;
  background: #ededed;
  padding: 0 clamp(12px, 3vw, 36px) clamp(24px, 4vw, 48px);
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
}
@media (min-width: 640px) {
  .moments-page {
    max-width: 720px;
  }
}
@media (min-width: 900px) {
  .moments-page {
    max-width: 880px;
    margin-top: 10px;
  }
}
@media (min-width: 1200px) {
  .moments-page {
    max-width: 960px;
  }
}
.moments-header {
  position: sticky;
  top: 0;
  z-index: 20;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 4px;
  margin: 0 -4px;
  background: rgba(237, 237, 237, 0.92);
  backdrop-filter: blur(8px);
  border-bottom: 1px solid #d9d9d9;
}
.back-btn {
  font-size: 20px;
  padding: 4px 8px;
}
.moments-title {
  flex: 1;
  margin: 0;
  font-size: 17px;
  font-weight: 600;
  color: #191919;
  text-align: center;
  padding-right: 36px;
  line-height: 1.35;
  word-break: break-word;
}
@media (min-width: 640px) {
  .moments-title {
    font-size: 18px;
    padding-right: 44px;
  }
}
@media (min-width: 900px) {
  .moments-title {
    font-size: 19px;
  }
}
.moments-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  padding: 12px 0 0;
  width: 100%;
  min-width: 0;
}
.moments-body--empty {
  justify-content: center;
  min-height: 0;
}
.moments-empty {
  padding: 24px 8px;
}
.moment {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  padding: 14px 12px 12px;
  margin-bottom: 10px;
  background: #fff;
  border-radius: 8px;
  border: 1px solid #e5e5e5;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.04);
}
@media (min-width: 640px) {
  .moment {
    gap: 14px;
    padding: 18px 16px 16px;
    margin-bottom: 12px;
    border-radius: 10px;
  }
}
@media (min-width: 900px) {
  .moment {
    padding: 20px 20px 18px;
  }
}
.avatar {
  width: 42px;
  height: 42px;
  border-radius: 4px;
  background: linear-gradient(145deg, #7eb6ff, #576b95);
  color: #fff;
  font-size: 18px;
  font-weight: 600;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
@media (min-width: 640px) {
  .avatar {
    width: 48px;
    height: 48px;
    font-size: 20px;
  }
}
.moment-main {
  flex: 1;
  min-width: 0;
}
.nick-row {
  margin-bottom: 4px;
}
.nick {
  font-size: 15px;
  font-weight: 600;
  color: #576b95;
}
@media (min-width: 640px) {
  .nick {
    font-size: 16px;
  }
}
.dish-line {
  margin: 0 0 6px;
  font-size: 15px;
  font-weight: 500;
  color: #1a1a1a;
  line-height: 1.45;
}
@media (min-width: 640px) {
  .dish-line {
    font-size: 16px;
  }
}
.text {
  margin: 0 0 8px;
  font-size: 15px;
  color: #333;
  line-height: 1.55;
  white-space: pre-wrap;
  word-break: break-word;
}
@media (min-width: 640px) {
  .text {
    font-size: 16px;
    line-height: 1.6;
  }
}
.photo-wrap {
  margin-bottom: 8px;
  max-width: min(280px, 100%);
}
@media (min-width: 640px) {
  .photo-wrap {
    max-width: min(520px, 100%);
  }
}
@media (min-width: 900px) {
  .photo-wrap {
    max-width: min(640px, 100%);
  }
}
.photo-one {
  width: 100%;
  max-height: 220px;
  border-radius: 4px;
  display: block;
}
@media (min-width: 640px) {
  .photo-one {
    max-height: min(400px, 50vh);
  }
}
@media (min-width: 900px) {
  .photo-one {
    max-height: min(480px, 52vh);
  }
}
.meta {
  font-size: 12px;
  color: #8c8c8c;
}
@media (min-width: 640px) {
  .meta {
    font-size: 13px;
  }
}
</style>
