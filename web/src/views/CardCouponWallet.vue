<template>
  <div class="wallet-page">
    <el-card>
      <template #header>
        <div class="header-row">
          <span class="title">卡券背包</span>
          <el-button size="small" :loading="loading" @click="load">刷新</el-button>
        </div>
      </template>

      <el-skeleton v-if="loading" :rows="4" animated />

      <template v-else>
        <el-empty v-if="isWalletEmpty" class="wallet-empty" description="空空如也" />

        <template v-else>
          <div v-if="data?.paired" class="pair-meta">
            <span class="meta-label">当前队友</span>
            <span class="meta-value">{{ partnerLabel }}</span>
          </div>

          <div class="card-grid">
            <div v-for="item in ownedItems" :key="item.id" class="coupon-card">
              <div class="coupon-card-head">
                <span class="coupon-title">{{ item.title }}</span>
                <el-tag type="success" effect="plain" round>× {{ item.quantity }}</el-tag>
              </div>
              <p class="coupon-desc">{{ item.description }}</p>
            </div>
          </div>
        </template>
      </template>
    </el-card>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { pairModeService } from '../services/pairMode'

const loading = ref(true)
const data = ref(null)

const displayItems = computed(() => {
  const items = data.value?.items
  return Array.isArray(items) ? items : []
})

const ownedItems = computed(() =>
  displayItems.value.filter((i) => Number(i.quantity) > 0)
)

const isWalletEmpty = computed(() => ownedItems.value.length === 0)

const partnerLabel = computed(() => {
  const r = String(data.value?.partnerRemark || '').trim()
  const n = String(data.value?.partnerUsername || '').trim()
  return r || n || '队友'
})

async function load() {
  loading.value = true
  try {
    data.value = await pairModeService.getCardWallet()
  } catch {
    data.value = {
      paired: false,
      partnerUsername: '',
      partnerRemark: '',
      listenToMeCardCount: 0,
      items: []
    }
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<style scoped>
.wallet-page {
  width: 100%;
  max-width: 980px;
  margin: clamp(12px, 2vw, 24px) auto;
  padding: 0 clamp(12px, 3vw, 32px);
  box-sizing: border-box;
}
.header-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.title {
  font-size: 18px;
  font-weight: 700;
}
.wallet-empty {
  padding: 32px 0 48px;
}
.pair-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 8px 16px;
  margin-bottom: 18px;
  padding: 12px 14px;
  background: #f5f7fa;
  border-radius: 8px;
  font-size: 14px;
}
.meta-label {
  color: #909399;
}
.meta-value {
  font-weight: 600;
  color: #303133;
}
.card-grid {
  display: grid;
  gap: 14px;
  grid-template-columns: 1fr;
}
@media (min-width: 720px) {
  .card-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px;
  }
}
@media (min-width: 1100px) {
  .card-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
.coupon-card {
  border: 1px solid #ebeef5;
  border-radius: 10px;
  padding: 16px 18px;
  background: #fff;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.04);
}
.coupon-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 10px;
}
.coupon-title {
  font-size: 16px;
  font-weight: 600;
  color: #303133;
}
.coupon-desc {
  margin: 0;
  font-size: 13px;
  color: #606266;
  line-height: 1.55;
}
</style>
