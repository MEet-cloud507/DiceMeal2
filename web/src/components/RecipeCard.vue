<template>
  <div
    class="recipe-card"
    @click="goToDetail"
  >
    <div class="image-wrapper">
      <el-image
        :src="recipe.images?.[0] || '/default-recipe.jpg'"
        fit="cover"
        class="recipe-image"
      >
        <template #error>
          <div class="image-placeholder">
            <el-icon :size="36"><Food /></el-icon>
          </div>
        </template>
      </el-image>
    </div>
    <div
      v-if="pairPickMode && partnerRec"
      class="pair-rec-bar"
      @click.stop="onRecommendClick"
    >
      <span class="pair-rec-av" aria-hidden="true">{{ partnerRec.initial }}</span>
      <div class="pair-rec-meta">
        <span class="pair-rec-title">推荐给队友</span>
        <span v-if="partnerRec.subLine" class="pair-rec-sub">{{ partnerRec.subLine }}</span>
      </div>
    </div>
    <div class="difficulty">
      <el-rate
        :model-value="recipe.difficulty"
        :max="5"
        disabled
        show-score
        text-color="#ff9900"
        score-template="难度 {value} 星"
      />
    </div>
    <div class="content">
      <h3 class="name">{{ recipe.name }}</h3>
      <p class="category">{{ getCategoryName(recipe.category) }}</p>
      <div class="ingredients-preview">
        <el-tag
          v-for="ing in safeIngredients.slice(0, 3)"
          :key="ing"
          size="small"
          class="ingredient-tag"
        >
          {{ ing }}
        </el-tag>
        <span v-if="safeIngredients.length > 3" class="more">
          +{{ safeIngredients.length - 3 }}
        </span>
      </div>
    </div>
    <div class="actions" @click.stop>
      <el-button
        :type="isFavorite ? 'danger' : 'default'"
        :icon="isFavorite ? StarFilled : Star"
        circle
        @click="toggleFavorite"
      />
    </div>
    <div
      v-if="pairPickMode"
      class="pair-add-wrap"
      @click.stop
    >
      <el-tooltip content="加入本场收集栏" placement="top">
        <el-button
          type="primary"
          class="pair-add-btn"
          circle
          :plain="inPairCart"
          @click="onAddPairCart"
        >
          <el-icon><Plus /></el-icon>
        </el-button>
      </el-tooltip>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { Food, Star, StarFilled, Plus } from '@element-plus/icons-vue'
import { useUserStore } from '../stores/user'
import { playHeartBubble } from '../utils/sfx'

const props = defineProps({
  recipe: {
    type: Object,
    required: true
  },
  navigationQuery: {
    type: Object,
    default: () => ({})
  },
  pairPickMode: {
    type: Boolean,
    default: false
  },
  inPairCart: {
    type: Boolean,
    default: false
  },
  partnerRec: {
    type: Object,
    default: null
  }
})

const emit = defineEmits(['addPairCart', 'recommendPartner'])

const router = useRouter()
const userStore = useUserStore()

const safeIngredients = computed(() => props.recipe.ingredients || [])
const isFavorite = computed(() => userStore.isFavorite(props.recipe.id))

const categoryNames = {
  'aquatic': '水产',
  'breakfast': '早餐',
  'condiment': '调料',
  'dessert': '甜品',
  'drink': '饮料',
  'meat_dish': '荤菜',
  'semi-finished': '半成品加工',
  'staple': '主食',
  'vegetable_dish': '素菜'
}

function getCategoryName(categoryId) {
  return categoryNames[categoryId] || categoryId
}

function goToDetail() {
  userStore.addToHistory(props.recipe)
  const loc = {
    path: `/recipes/${props.recipe.id}`,
    query: props.navigationQuery || {}
  }
  if (props.pairPickMode) {
    const r = router.resolve(loc)
    window.open(r.href, '_blank', 'noopener,noreferrer')
    return
  }
  router.push(loc)
}

function onAddPairCart() {
  emit('addPairCart', props.recipe)
}

function onRecommendClick() {
  emit('recommendPartner', props.recipe)
}

async function toggleFavorite() {
  const wasFavorite = isFavorite.value
  await userStore.toggleFavorite(props.recipe)
  if (!wasFavorite) {
    playHeartBubble()
  }
}
</script>

<style scoped>
.recipe-card {
  background: linear-gradient(180deg, rgba(255, 250, 252, 0.95), rgba(255, 255, 255, 0.9));
  border-radius: 18px;
  overflow: visible;
  border: 1px solid rgba(255, 189, 214, 0.45);
  box-shadow: 0 8px 20px rgba(255, 143, 177, 0.16);
  transition: all 0.3s;
  cursor: pointer;
  position: relative;
  backdrop-filter: blur(10px);
}

.recipe-card:hover {
  transform: translateY(-4px) scale(1.01);
  box-shadow: 0 12px 28px rgba(255, 143, 177, 0.24);
}

.image-wrapper {
  height: 170px;
  overflow: hidden;
  border-radius: 18px 18px 0 0;
}

.recipe-image {
  width: 100%;
  height: 100%;
}

.image-placeholder {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #f8f3f7;
  color: #b2a2b0;
}

.pair-rec-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
  margin: 0;
  border-bottom: 1px solid rgba(235, 238, 245, 0.9);
  background: rgba(250, 252, 255, 0.95);
  cursor: pointer;
  transition: background 0.2s ease, color 0.2s ease;
}

.pair-rec-bar:hover {
  background: rgba(230, 244, 255, 0.95);
}

.pair-rec-bar:hover .pair-rec-title {
  color: #409eff;
}

.pair-rec-bar:hover .pair-rec-sub {
  color: #66b1ff;
}

.pair-rec-av {
  flex-shrink: 0;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: linear-gradient(135deg, #ecf5ff, #d9ecff);
  color: #409eff;
  font-size: 14px;
  font-weight: 600;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid rgba(64, 158, 255, 0.35);
}

.pair-rec-meta {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.pair-rec-title {
  font-size: 13px;
  font-weight: 600;
  color: #606266;
  transition: color 0.2s ease;
}

.pair-rec-sub {
  font-size: 12px;
  color: #909399;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  transition: color 0.2s ease;
}

.difficulty {
  padding: 10px 12px 0;
  border-radius: 10px;
}

.content {
  padding: 16px;
}

.name {
  font-size: 18px;
  font-weight: 600;
  color: #5f4b5f;
  margin-bottom: 8px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.category {
  font-size: 14px;
  color: #a56a8a;
  margin-bottom: 12px;
}

.ingredients-preview {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.ingredient-tag {
  margin: 0;
}

.more {
  font-size: 12px;
  color: #a56a8a;
}

.actions {
  position: absolute;
  top: 12px;
  right: 12px;
}

.pair-add-wrap {
  position: absolute;
  right: 12px;
  bottom: 12px;
  z-index: 2;
}

.pair-add-btn {
  box-shadow: 0 4px 12px rgba(64, 158, 255, 0.35);
}
</style>
