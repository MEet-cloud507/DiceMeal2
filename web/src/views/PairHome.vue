<template>
  <div class="pair-home">
    <el-card>
      <template #header>
        <div class="title">一起吃什么（双人模式）</div>
      </template>
      <RelationIntimacyCards
        :groups="groups"
        show-invite-action
        @card-click="onCardClick"
        @invite="invitePartner"
      />
    </el-card>
  </div>
</template>

<script setup>
import { onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { pairModeService } from '../services/pairMode'
import { fetchPairCardGroups } from '../composables/usePairRelationCards'
import RelationIntimacyCards from '../components/pair/RelationIntimacyCards.vue'
import { isTakeoutHomeMode, postTeamPairEntryPath } from '../utils/pairFlowEntry'

const router = useRouter()
const groups = ref([])
const sentInviteCode = ref('')
let sentInviteTimer = null

async function loadCards() {
  groups.value = await fetchPairCardGroups()
}

function onCardClick(card) {
  if (!card.userId) {
    router.push({
      path: '/pair/bind',
      query: {
        relationType: card.relationType
      }
    })
    return
  }
  if (isTakeoutHomeMode()) {
    router.push('/pair/takeout-match')
    return
  }
  router.push({
    path: '/pair/intimacy',
    query: {
      slot: card.slotId,
      r: card.remark || '',
      n: card.username || ''
    }
  })
}

async function invitePartner(card) {
  if (!card?.userId) {
    ElMessage.warning('该卡片暂无可邀请用户')
    return
  }
  const invite = await pairModeService.inviteUser({
    inviteeId: card.userId,
    relationType: card.relationType
  })
  sentInviteCode.value = invite.inviteCode
  ElMessage.success('邀请已发送，等待对方处理')
}

async function checkSentInviteStatus() {
  if (!sentInviteCode.value) return
  const status = await pairModeService.getInvitationStatus(sentInviteCode.value)
  if (status.status === 'rejected') {
    ElMessage.warning('对方已拒绝邀请')
    sentInviteCode.value = ''
  }
  if (status.status === 'accepted') {
    ElMessage.success('对方已接受邀请，进入双人流程')
    sentInviteCode.value = ''
    router.push(postTeamPairEntryPath())
  }
}

onMounted(async () => {
  try {
    await pairModeService.enterPairMode({
      clientTs: Date.now(),
      timezoneOffsetMinutes: new Date().getTimezoneOffset()
    })
  } catch (error) {
    // ignore tracking failures
  }
  await loadCards()
  sentInviteTimer = setInterval(() => {
    checkSentInviteStatus().catch(() => {})
  }, 3000)
})

onUnmounted(() => {
  if (sentInviteTimer) clearInterval(sentInviteTimer)
})
</script>

<style scoped>
.pair-home {
  max-width: 920px;
  margin: 20px auto;
}
.title {
  font-size: 18px;
  font-weight: 700;
}
</style>
