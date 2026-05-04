<template>
  <div class="pair-page">
    <el-card>
      <template #header><div class="title">P2 绑定页</div></template>
      <el-form :model="form" label-width="120px" class="form">
        <el-form-item label="邀请码">
          <el-input v-model="form.inviteCode" placeholder="输入对方邀请码" />
        </el-form-item>
        <el-form-item label="关系类型">
          <el-input :model-value="form.relationType" disabled />
        </el-form-item>
        <el-form-item label="给对方备注">
          <el-input
            v-model="form.partnerNote"
            type="textarea"
            :rows="2"
            maxlength="120"
            show-word-limit
            placeholder="绑定后向对方展示的称呼/备注（可在亲密空间修改）"
          />
        </el-form-item>
      </el-form>
      <el-button type="success" :loading="loading" @click="bind">完成绑定</el-button>
    </el-card>
  </div>
</template>

<script setup>
import { reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { useRoute, useRouter } from 'vue-router'
import { usePairCookStore } from '../stores/pairCook'
import { postTeamPairEntryPath } from '../utils/pairFlowEntry'

const router = useRouter()
const route = useRoute()
const store = usePairCookStore()
const loading = ref(false)
const form = reactive({
  inviteCode: '',
  relationType: '情侣',
  customRelationType: '',
  partnerNote: ''
})
const ALLOWED_TYPES = new Set(['情侣', '家人', '闺蜜', '朋友/同学', '伴侣', '室友', '自定义'])
const routeType = String(route.query.relationType || '')
if (ALLOWED_TYPES.has(routeType)) {
  form.relationType = routeType
}

async function bind() {
  if (!form.inviteCode) {
    ElMessage.warning('请先输入邀请码')
    return
  }
  loading.value = true
  try {
    await store.bind(form)
    ElMessage.success('绑定成功')
    router.push(postTeamPairEntryPath())
  } catch (error) {
    ElMessage.error(error?.response?.data?.error || '绑定失败')
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.pair-page {
  max-width: 820px;
  margin: 20px auto;
}
.title {
  font-size: 18px;
  font-weight: 700;
}
.form {
  margin: 14px 0;
}
</style>
