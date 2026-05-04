<template>
  <div class="pair-page">
    <el-card>
      <template #header><div class="title">P5 完成页</div></template>
      <p>会话完成，记录卡已生成。</p>
      <p v-if="store.finishResult">亲密度经验（展示阶段已结算）：{{ store.finishResult.intimacyExp }}</p>
      <p v-if="store.finishResult">
        「这次听我的」卡（与队友共用背包）：{{ store.finishResult.listenToMeCardCount }}（每共同完成 10 道菜双方各得 1 张，达标时会有恭喜弹窗）
      </p>
      <p v-if="store.record">记录摘要：{{ store.record.summary }}</p>
      <el-button type="primary" @click="$router.push('/pair/space')">进入关系空间</el-button>
    </el-card>
  </div>
</template>

<script setup>
import { usePairCookStore } from '../stores/pairCook'

const store = usePairCookStore()
</script>

<style scoped>
.pair-page {
  max-width: 760px;
  margin: 20px auto;
}
.title {
  font-size: 18px;
  font-weight: 700;
}
</style>
