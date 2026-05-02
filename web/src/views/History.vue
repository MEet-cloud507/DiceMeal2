<template>
  <div class="history">
    <div class="header">
      <h1 class="title">历史记录</h1>
      <el-button
        v-if="groupedHistory.length > 0"
        type="danger"
        @click="confirmClear"
      >
        清空全部
      </el-button>
    </div>

    <div v-if="groupedHistory.length > 0" class="history-list">
      <div
        v-for="group in groupedHistory"
        :key="group.date"
        class="history-group"
      >
        <h3 class="date-title">{{ group.date }}</h3>
        <div class="recipe-list">
          <div
            v-for="item in group.items"
            :key="item.id + item.viewedAt"
            class="history-item"
            @click="goToRecipe(item)"
          >
            <el-image
              :src="item.images[0] || '/default-recipe.jpg'"
              fit="cover"
              class="item-image"
            >
              <template #error>
                <div class="image-placeholder">
                  <el-icon><Food /></el-icon>
                </div>
              </template>
            </el-image>
            <div class="item-info">
              <h4 class="item-name">{{ item.name }}</h4>
              <div class="item-meta">
                <el-rate
                  :model-value="item.difficulty"
                  :max="5"
                  disabled
                  show-score
                  text-color="#ff9900"
                  score-template="难度 {value} 星"
                />
                <span class="view-time">{{ formatTime(item.viewedAt) }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div v-else class="empty">
      <el-empty description="还没有浏览记录">
        <el-button type="primary" @click="goToRecipes">去浏览菜谱</el-button>
      </el-empty>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessageBox, ElMessage } from 'element-plus'
import { Food } from '@element-plus/icons-vue'
import { useUserStore } from '../stores/user'
import { useAuthStore } from '../stores/auth'
import { useDataLoader } from '../composables/useDataLoader'

const router = useRouter()
const userStore = useUserStore()
const authStore = useAuthStore()

const groupedHistory = computed(() => {
  const groups = {}
  
  for (const item of userStore.history) {
    const date = new Date(item.viewedAt).toLocaleDateString('zh-CN', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    })
    
    if (!groups[date]) {
      groups[date] = []
    }
    groups[date].push(item)
  }
  
  return Object.entries(groups).map(([date, items]) => ({
    date,
    items
  }))
})

function formatTime(isoString) {
  const date = new Date(isoString)
  return date.toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit'
  })
}

function goToRecipe(recipe) {
  router.push(`/recipes/${recipe.id}`)
}

function confirmClear() {
  ElMessageBox.confirm(
    '确定要清空所有历史记录吗？此操作不可恢复。',
    '确认清空',
    {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning'
    }
  ).then(() => {
    userStore.clearHistory()
    ElMessage.success('已清空历史记录')
  }).catch(() => {})
}

function goToRecipes() {
  router.push('/recipes')
}

// 使用数据加载器处理认证状态变化和初始加载
useDataLoader(async () => {
  // 确保历史数据已加载
  await userStore.loadHistory()
})
</script>

<style scoped>
.history {
  padding: 20px 0;
}

.header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 30px;
}

.title {
  font-size: 28px;
  font-weight: 600;
  color: #303133;
  margin: 0;
}

.history-list {
  display: flex;
  flex-direction: column;
  gap: 30px;
}

.history-group {
  background: rgba(255, 255, 255, 0.65);
  border-radius: 12px;
  padding: 24px;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.08);
  backdrop-filter: blur(10px);
}

.date-title {
  font-size: 18px;
  font-weight: 600;
  color: #303133;
  margin-bottom: 16px;
  padding-bottom: 12px;
  border-bottom: 1px solid #e4e7ed;
}

.recipe-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.history-item {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 12px;
  border-radius: 8px;
  cursor: pointer;
  transition: background 0.3s;
}

.history-item:hover {
  background: #f5f7fa;
}

.item-image {
  width: 80px;
  height: 80px;
  border-radius: 8px;
  flex-shrink: 0;
}

.image-placeholder {
  width: 80px;
  height: 80px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #f5f7fa;
  color: #909399;
  border-radius: 8px;
}

.item-info {
  flex: 1;
}

.item-name {
  font-size: 16px;
  font-weight: 500;
  color: #303133;
  margin-bottom: 8px;
}

.item-meta {
  display: flex;
  align-items: center;
  gap: 16px;
}

.view-time {
  font-size: 14px;
  color: #909399;
}

.empty {
  padding: 80px 0;
}
</style>
