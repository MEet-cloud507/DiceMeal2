<template>
  <div class="tips-page">
    <div class="header">
      <h2>烹饪技巧</h2>
      <el-input v-model="keyword" placeholder="搜索技巧标题或内容" clearable class="search-input" />
    </div>

    <div v-if="filteredTips.length > 0" class="tips-grid">
      <div
        v-for="tip in filteredTips"
        :key="tip.id"
        class="tip-card"
        @click="goToTipDetail(tip.id)"
      >
        <h3>{{ tip.name }}</h3>
        <p>{{ getExcerpt(tip.content) }}</p>
      </div>
    </div>
    <div v-else class="empty">
      <el-empty description="没有找到匹配的技巧" />
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useRecipesStore } from '../stores/recipes'

const router = useRouter()
const recipesStore = useRecipesStore()
const keyword = ref('')

const filteredTips = computed(() => {
  const base = recipesStore.tipsList || []
  const q = keyword.value.trim().toLowerCase()
  if (!q) return base
  return base.filter((tip) => {
    const title = String(tip.name || '').toLowerCase()
    const content = String(tip.content || '').toLowerCase()
    return title.includes(q) || content.includes(q)
  })
})

function getExcerpt(content) {
  const plain = String(content || '')
    .replace(/[#>*`]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return plain.slice(0, 70) + (plain.length > 70 ? '...' : '')
}

function goToTipDetail(id) {
  router.push(`/recipes/${id}`)
}

onMounted(async () => {
  if (!recipesStore.allRecipes.length) {
    await recipesStore.loadRecipes()
  }
})
</script>

<style scoped>
.tips-page { padding: 20px 0; }
.header { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 20px; }
.search-input { max-width: 320px; }
.tips-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 16px; }
.tip-card {
  background: rgba(255, 255, 255, 0.88);
  border-radius: 14px;
  border: 1px solid rgba(255, 183, 206, 0.4);
  padding: 14px;
  cursor: pointer;
  transition: all 0.2s ease;
}
.tip-card:hover { transform: translateY(-2px); box-shadow: 0 8px 18px rgba(255, 143, 177, 0.18); }
.tip-card h3 { margin: 0 0 8px; color: #5f4b5f; font-size: 16px; }
.tip-card p { margin: 0; color: #7b6c7b; line-height: 1.6; font-size: 13px; }
.empty { padding: 60px 0; }
</style>
