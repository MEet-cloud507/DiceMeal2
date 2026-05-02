<template>
  <div class="review-section">
    <div class="rating-summary">
      <div class="average-rating">
        <span class="rating-number">{{ averageRating }}</span>
        <el-rate
          :model-value="averageRating"
          :max="5"
          disabled
          show-score
          text-color="#ff9900"
        />
        <span class="review-count">{{ totalReviews }} 条评价</span>
      </div>
    </div>

    <div v-if="authStore.isAuthenticated" class="user-review">
      <h4>我的评价</h4>
      <div class="review-form">
        <el-rate
          v-model="userRating"
          :max="5"
          show-text
          :texts="['很差', '较差', '一般', '很好', '非常好']"
        />
        <el-input
          v-model="userComment"
          type="textarea"
          :rows="3"
          placeholder="分享你的烹饪体验..."
          maxlength="500"
          show-word-limit
        />
        <el-upload
          v-model:file-list="uploadFiles"
          :auto-upload="false"
          :limit="4"
          list-type="picture-card"
          accept="image/*"
        >
          <el-icon><Plus /></el-icon>
        </el-upload>
        <div class="form-actions">
          <el-button type="primary" @click="submitReview" :loading="submitting">
            {{ userReview ? '更新评价' : '提交评价' }}
          </el-button>
          <el-button v-if="userReview" @click="deleteReview" :loading="deleting">
            删除评价
          </el-button>
        </div>
      </div>
    </div>

    <div v-else class="login-prompt">
      <el-alert
        title="登录后即可评价"
        type="info"
        :closable="false"
        show-icon
      >
        <template #default>
          <router-link to="/login">点击登录</router-link>
        </template>
      </el-alert>
    </div>

    <div class="reviews-list">
      <h4>所有评价</h4>
      <div class="sort-actions">
        <el-select v-model="sortBy" size="small" @change="loadReviews">
          <el-option label="最新" value="newest" />
          <el-option label="最早" value="oldest" />
          <el-option label="评分最高" value="rating" />
          <el-option label="点赞最多" value="likes" />
        </el-select>
      </div>
      <div v-if="reviews.length > 0" class="reviews">
        <div v-for="review in reviews" :key="review.id" class="review-item">
          <div class="review-header">
            <span class="username">{{ review.user?.username || '匿名用户' }}</span>
            <el-rate
              :model-value="review.rating"
              :max="5"
              disabled
              text-color="#ff9900"
            />
            <span class="date">{{ formatDate(review.createdAt) }}</span>
          </div>
          <div v-if="review.comment" class="review-content">
            {{ review.comment }}
          </div>
          <div v-if="review.images && review.images.length > 0" class="review-images">
            <el-image
              v-for="img in review.images"
              :key="img"
              :src="resolveImage(img)"
              fit="cover"
              class="review-image"
              :preview-src-list="review.images.map(resolveImage)"
            />
          </div>
          <div class="review-actions">
            <el-button size="small" @click="likeReview(review)">点赞 {{ review.likes || 0 }}</el-button>
            <el-button size="small" @click="toggleReply(review.id)">回复</el-button>
          </div>
          <div v-if="replyingTo === review.id" class="reply-editor">
            <el-input v-model="replyText" type="textarea" :rows="2" placeholder="写下你的回复..." />
            <div class="form-actions">
              <el-button size="small" @click="toggleReply(null)">取消</el-button>
              <el-button type="primary" size="small" @click="submitReply(review.id)">发送回复</el-button>
            </div>
          </div>
          <div v-if="review.replies && review.replies.length > 0" class="reply-list">
            <div v-for="reply in review.replies" :key="reply.id" class="reply-item">
              <div class="review-header">
                <span class="username">{{ reply.user?.username || '匿名用户' }}</span>
                <span class="date">{{ formatDate(reply.createdAt) }}</span>
              </div>
              <div v-if="reply.comment" class="review-content">{{ reply.comment }}</div>
              <div v-if="reply.images && reply.images.length > 0" class="review-images">
                <el-image
                  v-for="img in reply.images"
                  :key="img"
                  :src="resolveImage(img)"
                  fit="cover"
                  class="review-image"
                  :preview-src-list="reply.images.map(resolveImage)"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
      <el-empty v-else description="暂无评价" />
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { Plus } from '@element-plus/icons-vue'
import { useAuthStore } from '../stores/auth'
import { reviewService } from '../services/api'
import { API_URL } from '../services/config'

const props = defineProps({
  recipeId: {
    type: String,
    required: true
  }
})

const authStore = useAuthStore()

const reviews = ref([])
const averageRating = ref(0)
const totalReviews = ref(0)
const userRating = ref(0)
const userComment = ref('')
const userReview = ref(null)
const submitting = ref(false)
const deleting = ref(false)
const sortBy = ref('newest')
const replyingTo = ref(null)
const replyText = ref('')
const uploadFiles = ref([])

async function loadReviews() {
  try {
    const data = await reviewService.getRecipeReviews(props.recipeId, sortBy.value)
    if (Array.isArray(data)) {
      // Backward compatibility with old API shape
      reviews.value = data
      return
    }
    reviews.value = data.reviews || []
    averageRating.value = data.averageRating || 0
    totalReviews.value = data.totalReviews || 0
  } catch (error) {
    console.error('加载评价失败:', error)
  }
}

async function loadUserReview() {
  if (!authStore.isAuthenticated) return
  
  try {
    const data = await reviewService.getUserReview(props.recipeId)
    if (data) {
      userReview.value = data
      userRating.value = data.rating
      userComment.value = data.comment || ''
    }
  } catch (error) {
    console.error('加载用户评价失败:', error)
  }
}

async function submitReview() {
  if (userRating.value === 0) {
    ElMessage.warning('请选择评分')
    return
  }
  
  submitting.value = true
  try {
    await reviewService.addReview({
      recipeId: props.recipeId,
      rating: userRating.value,
      comment: userComment.value,
      images: uploadFiles.value.map((item) => item.raw).filter(Boolean)
    })
    ElMessage.success('评价提交成功')
    uploadFiles.value = []
    await loadReviews()
    await loadUserReview()
  } catch (error) {
    ElMessage.error('提交评价失败')
    console.error(error)
  } finally {
    submitting.value = false
  }
}

function toggleReply(reviewId) {
  replyingTo.value = reviewId;
  if (!reviewId) {
    replyText.value = '';
  }
}

async function submitReply(parentId) {
  if (!replyText.value.trim()) {
    ElMessage.warning('回复内容不能为空');
    return;
  }
  try {
    await reviewService.addReview({
      recipeId: props.recipeId,
      rating: 5,
      comment: replyText.value,
      parentId
    });
    replyText.value = '';
    replyingTo.value = null;
    await loadReviews();
  } catch (error) {
    ElMessage.error('回复失败');
  }
}

async function likeReview(review) {
  try {
    const result = await reviewService.likeReview(review.id);
    review.likes = result.likes;
  } catch (_error) {
    ElMessage.error('点赞失败');
  }
}

function resolveImage(url) {
  return url.startsWith('http') ? url : `${API_URL.replace('/api', '')}${url}`;
}

async function deleteReview() {
  deleting.value = true
  try {
    await reviewService.deleteReview(props.recipeId)
    ElMessage.success('评价已删除')
    userRating.value = 0
    userComment.value = ''
    userReview.value = null
    await loadReviews()
  } catch (error) {
    ElMessage.error('删除评价失败')
    console.error(error)
  } finally {
    deleting.value = false
  }
}

function formatDate(dateString) {
  const date = new Date(dateString)
  return date.toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  })
}

onMounted(() => {
  loadReviews()
  loadUserReview()
})
</script>

<style scoped>
.review-section {
  margin-top: 40px;
  padding: 24px;
  background: rgba(255, 255, 255, 0.65);
  border-radius: 12px;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.08);
}

.rating-summary {
  margin-bottom: 24px;
  padding-bottom: 24px;
  border-bottom: 1px solid #ebeef5;
}

.average-rating {
  display: flex;
  align-items: center;
  gap: 16px;
}

.rating-number {
  font-size: 48px;
  font-weight: bold;
  color: #ff9900;
}

.review-count {
  color: #909399;
  font-size: 14px;
}

.user-review {
  margin-bottom: 24px;
  padding-bottom: 24px;
  border-bottom: 1px solid #ebeef5;
}

.user-review h4 {
  margin-bottom: 16px;
  color: #303133;
}

.review-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.form-actions {
  display: flex;
  gap: 12px;
}

.login-prompt {
  margin-bottom: 24px;
}

.login-prompt a {
  color: #409eff;
  text-decoration: none;
}

.login-prompt a:hover {
  text-decoration: underline;
}

.reviews-list h4 {
  margin-bottom: 16px;
  color: #303133;
}

.sort-actions {
  margin-bottom: 12px;
}

.reviews {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.review-item {
  padding: 16px;
  background: #f5f7fa;
  border-radius: 8px;
}

.review-header {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 8px;
}

.username {
  font-weight: 500;
  color: #303133;
}

.date {
  color: #909399;
  font-size: 12px;
  margin-left: auto;
}

.review-content {
  color: #606266;
  line-height: 1.6;
}

.review-actions {
  display: flex;
  gap: 8px;
  margin-top: 8px;
}

.reply-list {
  margin-top: 12px;
  padding-left: 16px;
  border-left: 2px solid #e4e7ed;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.reply-item {
  background: #fff;
  border-radius: 6px;
  padding: 8px;
}

.reply-editor {
  margin-top: 10px;
}

.review-images {
  display: flex;
  gap: 8px;
  margin-top: 8px;
  flex-wrap: wrap;
}

.review-image {
  width: 96px;
  height: 96px;
  border-radius: 6px;
}
</style>
