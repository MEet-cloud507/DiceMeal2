<template>
  <div class="favorites">
    <div class="header">
      <h1 class="title">我的收藏</h1>
      <el-button
        v-if="userStore.favorites.length > 0"
        type="danger"
        @click="confirmClear"
      >
        清空全部
      </el-button>
    </div>

    <div v-if="userStore.favorites.length > 0" class="recipe-grid">
      <div
        v-for="recipe in userStore.favorites"
        :key="recipe.id"
        class="recipe-card-wrapper"
      >
        <RecipeCard :recipe="recipe" />
        <div class="status-panel">
          <span class="status-label">私有标记</span>
          <el-select
            :model-value="recipe.cookStatus || 'none'"
            size="small"
            class="status-select"
            @change="(v) => changeCookStatus(recipe.id, v)"
          >
            <el-option label="未标记" value="none" />
            <el-option label="第一次做" value="first_time" />
            <el-option label="已做过" value="done" />
            <el-option label="做失败了" value="failed" />
          </el-select>
        </div>
        <el-button
          class="remove-btn"
          type="danger"
          :icon="Delete"
          circle
          size="small"
          @click="removeFavorite(recipe.id)"
        />
      </div>
    </div>

    <div v-else class="empty">
      <el-empty description="还没有收藏任何菜谱">
        <el-button type="primary" @click="goToRecipes">去浏览菜谱</el-button>
      </el-empty>
    </div>
  </div>
</template>

<script setup>
import { Delete } from '@element-plus/icons-vue'
import { useRouter } from 'vue-router'
import { ElMessageBox, ElMessage } from 'element-plus'
import { useUserStore } from '../stores/user'
import { useAuthStore } from '../stores/auth'
import { useDataLoader } from '../composables/useDataLoader'
import RecipeCard from '../components/RecipeCard.vue'

const router = useRouter()
const userStore = useUserStore()
const authStore = useAuthStore()

function removeFavorite(recipeId) {
  userStore.removeFromFavorites(recipeId)
}

async function changeCookStatus(recipeId, status) {
  try {
    await userStore.updateFavoriteCookStatus(recipeId, status)
    ElMessage.success('状态已更新（仅自己可见）')
  } catch (_error) {
    ElMessage.error('更新状态失败')
  }
}

function confirmClear() {
  ElMessageBox.confirm(
    '确定要清空所有收藏吗？此操作不可恢复。',
    '确认清空',
    {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning'
    }
  ).then(() => {
    userStore.clearFavorites()
    ElMessage.success('已清空收藏')
  }).catch(() => {})
}

function goToRecipes() {
  router.push('/recipes')
}

// 使用数据加载器处理认证状态变化和初始加载
useDataLoader(async () => {
  // 确保收藏数据已加载
  await userStore.loadFavorites()
})
</script>

<style scoped>
.favorites {
  padding: 20px 0;
}

.recipe-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 24px;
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

.recipe-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 24px;
}

.recipe-card-wrapper {
  position: relative;
}

.status-panel {
  margin-top: 8px;
  background: rgba(255, 255, 255, 0.75);
  border-radius: 8px;
  padding: 8px;
}

.status-label {
  display: inline-block;
  margin-right: 8px;
  color: #606266;
  font-size: 13px;
}

.status-select {
  width: 170px;
}

.remove-btn {
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 10;
  opacity: 0;
  transition: opacity 0.3s;
}

.recipe-card-wrapper:hover .remove-btn {
  opacity: 1;
}

.empty {
  padding: 80px 0;
}
</style>
