<template>
  <div class="app">
    <div class="background-overlay"></div>
    <el-container class="content-wrapper">
      <el-header class="header">
        <div class="header-content" :class="{ 'takeout-mode': isTakeoutMode }">
          <router-link v-if="!pairFlowLocked" to="/" class="logo">
            <el-icon :size="32"><Food /></el-icon>
            <span>DiceMeal</span>
          </router-link>
          <div v-else class="logo logo--static" @click="warnPairNavLocked">
            <el-icon :size="32"><Food /></el-icon>
            <span>DiceMeal</span>
          </div>
          <div class="nav-right">
            <nav class="nav">
              <template v-if="pairFlowLocked">
                <span class="nav-item nav-item--disabled">首页</span>
                <template v-if="!isTakeoutMode">
                  <span class="nav-item nav-item--disabled">菜谱</span>
                  <span class="nav-item nav-item--disabled">技巧</span>
                  <span class="nav-item nav-item--disabled">收藏</span>
                </template>
              </template>
              <template v-else>
                <router-link to="/">首页</router-link>
                <template v-if="!isTakeoutMode">
                  <router-link to="/recipes">菜谱</router-link>
                  <router-link to="/tips">技巧</router-link>
                  <router-link to="/favorites">收藏</router-link>
                </template>
              </template>
            </nav>
            <el-button
              v-if="pairFlowLocked"
              type="danger"
              plain
              size="small"
              class="pair-exit-btn"
              @click="confirmExitPairFlow"
            >
              退出双人模式
            </el-button>
            <el-dropdown trigger="click" class="user-center" @command="handleUserCommand">
              <div class="avatar-btn" aria-label="用户中心">
                <el-avatar :size="38" class="avatar" :src="avatarDataUrl || undefined">
                  <el-icon><UserFilled /></el-icon>
                </el-avatar>
              </div>
              <template #dropdown>
                <el-dropdown-menu>
                  <el-dropdown-item command="/history">历史记录</el-dropdown-item>
                  <el-dropdown-item v-if="authStore.isAuthenticated" command="/pair/space">亲密空间</el-dropdown-item>
                  <el-dropdown-item v-if="authStore.isAuthenticated" command="upload-avatar">上传头像</el-dropdown-item>
                  <el-dropdown-item v-if="!authStore.isAuthenticated" command="/login">登录</el-dropdown-item>
                  <el-dropdown-item v-if="authStore.isAuthenticated" command="/profile">偏好设置</el-dropdown-item>
                  <el-dropdown-item v-if="authStore.isAuthenticated" command="logout" divided>退出登录</el-dropdown-item>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
            <router-link
              v-if="authStore.isAuthenticated"
              to="/pair/wallet"
              class="wallet-nav-btn"
              aria-label="卡券背包"
            >
              <el-icon :size="20"><CreditCard /></el-icon>
            </router-link>
            <button
              v-else
              type="button"
              class="wallet-nav-btn"
              aria-label="卡券背包（登录后可用）"
              @click="router.push({ path: '/login', query: { redirect: '/pair/wallet' } })"
            >
              <el-icon :size="20"><CreditCard /></el-icon>
            </button>
            <button class="help-nav-btn" type="button" aria-label="使用说明" @click="openHelpDialog">?</button>
            <input
              ref="avatarInputRef"
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              class="hidden-file-input"
              @change="handleAvatarFileChange"
            />
          </div>
        </div>
      </el-header>
      <el-main class="main">
        <router-view v-slot="{ Component, route }">
          <component v-if="Component" :is="Component" :key="route.fullPath" />
          <div v-else class="route-fallback">页面加载中...</div>
        </router-view>
      </el-main>
    </el-container>
    <el-dialog
      v-model="helpDialogVisible"
      title="DiceMeal 使用说明"
      width="min(960px, 92vw)"
      top="6vh"
    >
      <div class="help-content">
        <section>
          <h3>项目介绍</h3>
          <p>
            DiceMeal 是一个面向日常做饭场景的智能菜谱应用，主要解决“吃什么”和“怎么做”的问题，
            提供随机推荐、菜谱检索、收藏与历史、沉浸式做菜流程、双人协作（含「自己做」与「不想自己做」外卖匹配）、个性化偏好、评论互动等功能。
            它把零散的做饭信息变成清晰的流程，帮助用户更快做出选择、降低做饭门槛，
            并通过偏好与反馈逐步形成更贴合个人习惯的饮食助手。
          </p>
        </section>

        <section>
          <h3>界面按钮说明</h3>
          <h4>全局导航</h4>
          <ul>
            <li>首页：回到随机推荐页。</li>
            <li>菜谱：进入菜谱总览与筛选。</li>
            <li>技巧：查看烹饪知识与技巧。</li>
            <li>收藏：查看已收藏菜谱。</li>
            <li>用户菜单 历史记录：查看浏览轨迹。</li>
            <li>用户菜单 上传头像：更新头像。</li>
            <li>用户菜单 登录：进入登录页。</li>
            <li>用户菜单 偏好设置：进入个性化设置。</li>
            <li>用户菜单 退出登录：退出当前账号。</li>
            <li>顶部卡券图标：进入「这次听我的」等卡券背包（登录后可用）。</li>
            <li>处于「不想自己做」且已锁定在双人流程时，顶部「菜谱 / 技巧 / 收藏」会暂时不可用，可用「退出双人模式」结束流程。</li>
          </ul>

          <h4>首页</h4>
          <ul>
            <li>不想自己做？ / 🍳自己做：切换“做饭模式”和“外卖模式”。</li>
            <li>一起吃什么：进入双人互动做饭模式首页。</li>
            <li>开始随机：开始随机滚动推荐。</li>
            <li>停止：停止随机并给出结果。</li>
            <li>再换一个：重新随机一次。</li>
          </ul>

          <h4>双人互动模式（MVP）</h4>
          <ul>
            <li>关系卡片：按情侣/家人/闺蜜/朋友同学分组展示，点击卡片可打开侧边操作栏。</li>
            <li>访问亲密空间：从卡片侧边栏直接跳转对应关系空间。</li>
            <li>邀请对方：从卡片侧边栏发送邀请；对方可在弹窗中接受或拒绝。</li>
            <li>
              <strong>「自己做」做饭路径：</strong>绑定并接受邀请后，若首页为「自己做」，将进入<strong>双人分工（P3）</strong>：自动创建会话，双方选择备菜/做菜/合作并同步显示；一方先确认后，另一方须在
              60 秒内确认，否则退出双人流程回到首页。
            </li>
            <li>
              <strong>「不想自己做」外卖路径：</strong>绑定并接受邀请后，会进入<strong>双人外卖 · 想吃什么</strong>：双方在同一批菜名中各自多选并「确认我的选择」；都确认后，页面展示<strong>双方都选中的菜名</strong>；若无重合则显示匹配失败，并分别列出双方本轮已选菜名。出结果后本轮即结束，请用顶部<strong>返回双人首页</strong>离开（<strong>不会</strong>再进入分工选角页）。若在出结果前需要整轮重来，可在至少一方已确认时点击<strong>清空本轮（双方重选）</strong>。
            </li>
            <li>双人选菜（仅「自己做」路径）：分工确认后进入双人专属菜谱页，可用「+」加入收集栏，点头像栏推荐给队友（备注在绑定/亲密空间配置，对方右下角弹窗）；选好后进入双人做菜。</li>
            <li>双人做菜（P4）：步骤双确认流程。</li>
            <li>我已完成当前步骤：步骤双确认后才会推进到下一步。</li>
            <li>等等我：发送同步提醒（带节流限制，短时间不可重复发送）。</li>
            <li>完成会话：完成结算并生成记录卡；亲密度经验在首次进入展示阶段结算。「这次听我的」卡：有亲密关系的双方每共同完成 10 道菜（每次首次进入展示环节计 1 道），双方各得 1 张，达标时会有恭喜弹窗。</li>
            <li>关系空间：查看最近双人记录、成长进度与卡片库存。</li>
          </ul>

          <h4>菜谱卡片 / 菜谱详情</h4>
          <ul>
            <li>卡片星标按钮（空心/实心）：收藏/取消收藏。</li>
            <li>返回：返回上一页。</li>
            <li>做这道菜：进入沉浸式做菜模式并预选当前菜。</li>
            <li>收藏 / 已收藏：收藏状态切换。</li>
            <li>上一道菜、下一道菜：在当前浏览范围内切换菜谱。</li>
          </ul>

          <h4>收藏页</h4>
          <ul>
            <li>清空全部：清空收藏列表。</li>
            <li>删除圆形按钮：移除单个收藏。</li>
            <li>去浏览菜谱：跳转到菜谱页。</li>
          </ul>

          <h4>历史页</h4>
          <ul>
            <li>清空全部：清空历史记录。</li>
            <li>去浏览菜谱：跳转到菜谱页。</li>
          </ul>

          <h4>做菜模式</h4>
          <ul>
            <li>上移 / 下移：调整做菜顺序。</li>
            <li>移除：从任务清单删除菜品。</li>
            <li>加入清单：将推荐搭配菜加入队列。</li>
            <li>添加菜品：把选中菜加入任务。</li>
            <li>开始做菜：进入备菜阶段。</li>
            <li>添加：补充备菜项。</li>
            <li>全部备齐：一键完成备菜勾选。</li>
            <li>进入做菜：从备菜进入烹饪阶段。</li>
            <li>完成当前步骤：勾选当前步骤。</li>
            <li>进入完成环节：进入收尾阶段。</li>
            <li>继续下一道菜：切到下一道菜继续流程。</li>
            <li>完成任务：结束本次做菜任务。</li>
            <li>直接退出：不分享直接退出。</li>
            <li>提交并退出：可带图文分享到评论后退出。</li>
          </ul>

          <h4>评论区</h4>
          <ul>
            <li>提交评价 / 更新评价：发布或更新评分与评论。</li>
            <li>删除评价：删除自己的评价。</li>
            <li>点赞：给评论点赞。</li>
            <li>回复：展开回复输入框。</li>
            <li>取消：取消当前回复。</li>
            <li>发送回复：提交回复内容。</li>
          </ul>

          <h4>账号与偏好</h4>
          <ul>
            <li>登录页 登录：提交登录。</li>
            <li>注册页 注册：创建账号。</li>
            <li>注册页 保存偏好并进入：保存初始偏好后进入首页。</li>
            <li>注册页 跳过，稍后设置：跳过偏好设置。</li>
            <li>偏好页 识别过敏原：从文本自动提取过敏原。</li>
            <li>偏好页 均衡 / 清淡 / 重口：应用口味权重预设。</li>
            <li>偏好页 保存偏好：保存个人饮食配置。</li>
          </ul>
        </section>
      </div>
    </el-dialog>
    <el-dialog v-model="pairInviteDialogVisible" title="收到邀请" width="420px">
      <p v-if="incomingPairInvite">{{ incomingPairInvite.inviterName }} 邀请你进入双人模式</p>
      <template #footer>
        <el-button @click="respondPairInvite('reject')">拒绝</el-button>
        <el-button type="primary" @click="respondPairInvite('accept')">接受</el-button>
      </template>
    </el-dialog>
    <div
      v-if="cookEntryInviteUi.visible"
      class="cook-entry-invite-pop"
      role="dialog"
      aria-live="polite"
    >
      <p class="cook-entry-invite-head">双人做菜邀请</p>
      <p class="cook-entry-invite-msg">{{ cookEntryInviteUi.message }}</p>
      <p class="cook-entry-invite-count">{{ cookEntryInviteUi.countdown }} 秒后关闭</p>
      <el-button type="primary" size="small" @click="ackCookEntryInvite">一起开始</el-button>
    </div>
    <div
      v-if="prepHandoffInviteUi.visible"
      class="cook-entry-invite-pop prep-handoff-pop"
      role="dialog"
      aria-live="polite"
    >
      <p class="cook-entry-invite-head">备菜已完成</p>
      <p class="cook-entry-invite-msg">{{ prepHandoffInviteUi.message }}</p>
      <el-button type="primary" size="small" @click="ackPrepHandoff">开始烹饪</el-button>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { ElMessage, ElMessageBox, ElNotification } from 'element-plus'
import { Food, UserFilled, CreditCard } from '@element-plus/icons-vue'
import { useRecipesStore } from './stores/recipes'
import { useUserStore } from './stores/user'
import { useAuthStore } from './stores/auth'
import { usePairCookStore } from './stores/pairCook'
import { pairModeService } from './services/pairMode'
import { postTeamPairEntryPath } from './utils/pairFlowEntry'
import { setPairNavUnlockOnce } from './router'

const recipesStore = useRecipesStore()
const userStore = useUserStore()
const authStore = useAuthStore()
const pairStore = usePairCookStore()
const router = useRouter()
const route = useRoute()
const pairFlowLocked = computed(() => route.matched.some((r) => r.meta.pairFlowLocked))
const avatarInputRef = ref(null)
const avatarDataUrl = ref(localStorage.getItem('user-avatar') || '')
const isTakeoutMode = ref(localStorage.getItem('home-mode') === 'takeout')
const helpDialogVisible = ref(false)
const pairInviteDialogVisible = ref(false)
const incomingPairInvite = ref(null)
let pairInviteTimer = null
let globalPairSessionTimer = null
const HOME_HELP_SHOWN_KEY = 'home-help-dialog-shown-v1'

const cookEntryInviteUi = reactive({
  visible: false,
  message: '',
  countdown: 0,
  sessionId: '',
  deadlineTs: 0
})
const prepHandoffInviteUi = reactive({
  visible: false,
  message: '',
  sessionId: ''
})
let cookEntryCountTimer = null

function stopCookEntryCountdown() {
  if (cookEntryCountTimer) {
    clearInterval(cookEntryCountTimer)
    cookEntryCountTimer = null
  }
}

function findLastCookInviteMeta(session) {
  const evs = session?.events || []
  for (let i = evs.length - 1; i >= 0; i--) {
    const ev = evs[i]
    if (ev.eventType === 'pair_cook_entry_remind' || ev.eventType === 'pair_cook_entry_invited') {
      try {
        return JSON.parse(ev.meta || '{}')
      } catch {
        return {}
      }
    }
  }
  return {}
}

function findLastPrepHandoffMeta(session) {
  const evs = session?.events || []
  for (let i = evs.length - 1; i >= 0; i--) {
    const ev = evs[i]
    if (ev.eventType === 'pair_prep_handoff') {
      try {
        return JSON.parse(ev.meta || '{}')
      } catch {
        return {}
      }
    }
  }
  return {}
}

function syncPrepHandoffInviteUi() {
  const s = pairStore.session
  const uid = Number(authStore.user?.id)
  if (!authStore.isAuthenticated || !s?.sessionId || s.status !== 'active') {
    prepHandoffInviteUi.visible = false
    return
  }
  if (Number(s.pairPrepCookHandoff) !== 1) {
    prepHandoffInviteUi.visible = false
    return
  }
  const meta = findLastPrepHandoffMeta(s)
  const cookUserId = Number(meta.cookUserId)
  if (!Number.isFinite(cookUserId) || uid !== cookUserId) {
    prepHandoffInviteUi.visible = false
    return
  }
  const who = String(meta.prepUsername || '队友').trim() || '队友'
  const remark = String(meta.prepRemark || '').trim()
  prepHandoffInviteUi.visible = true
  prepHandoffInviteUi.sessionId = s.sessionId
  prepHandoffInviteUi.message = remark
    ? `「${who}」（${remark}）已完成备菜分工，请您开始烹饪步骤。`
    : `「${who}」已完成备菜分工，请您开始烹饪步骤。`
}

function syncCookEntryInviteUi() {
  const s = pairStore.session
  const uid = Number(authStore.user?.id)
  if (!authStore.isAuthenticated || !s?.sessionId || s.status !== 'active') {
    cookEntryInviteUi.visible = false
    cookEntryInviteUi.deadlineTs = 0
    return
  }
  const exp = s.cookInviteExpiresAt
  const ini = Number(s.cookInviteInitiatorId)
  if (!exp || !Number.isFinite(ini) || ini === 0 || uid === ini) {
    cookEntryInviteUi.visible = false
    cookEntryInviteUi.deadlineTs = 0
    return
  }
  const deadline = new Date(exp).getTime()
  const now = Date.now()
  if (deadline <= now) {
    cookEntryInviteUi.visible = false
    cookEntryInviteUi.deadlineTs = 0
    return
  }
  const meta = findLastCookInviteMeta(s)
  const who = (meta.fromUsername || '队友').trim() || '队友'
  const remark = String(meta.remark || '').trim()
  cookEntryInviteUi.deadlineTs = deadline
  cookEntryInviteUi.visible = true
  cookEntryInviteUi.sessionId = s.sessionId
  cookEntryInviteUi.message = remark
    ? `您的「${who}」（${remark}）已经准备好啦！对方邀请您一起开始!`
    : `您的「${who}」已经准备好啦！对方邀请您一起开始!`
  cookEntryInviteUi.countdown = Math.max(0, Math.ceil((deadline - now) / 1000))
}

function collabFirstDoneStorageKey(sessionId) {
  return `dm_pair_collab_first_done_maxid_${sessionId}`
}

/** 双方均为 collab 时：任一方首次点完当前步骤只通知对方一次（按事件 id 去重） */
function syncCollabFirstDoneNotify() {
  const s = pairStore.session
  const uid = Number(authStore.user?.id)
  if (!authStore.isAuthenticated || !s?.sessionId || s.status !== 'active') return
  if (String(s.rolePickUserA || '') !== 'collab' || String(s.rolePickUserB || '') !== 'collab') return

  const evs = Array.isArray(s.events) ? s.events : []
  const key = collabFirstDoneStorageKey(s.sessionId)
  let maxShown = Number(sessionStorage.getItem(key) || '0') || 0

  const fresh = evs.filter((ev) => ev.eventType === 'pair_collab_step_first_done' && Number(ev.id) > maxShown)
  fresh.sort((a, b) => Number(a.id) - Number(b.id))

  for (const ev of fresh) {
    const eid = Number(ev.id)
    const actor = Number(ev.actorId)
    if (!Number.isFinite(eid)) continue
    if (actor === uid) {
      maxShown = Math.max(maxShown, eid)
      continue
    }
    let stepName = '当前步骤'
    try {
      const m = JSON.parse(ev.meta || '{}')
      if (m.stepName) stepName = String(m.stepName)
    } catch {
      /* ignore */
    }
    const whoDone =
      actor === Number(s.userAId)
        ? String(s.partnerUserAName || '队友').trim() || '队友'
        : String(s.partnerUserBName || '队友').trim() || '队友'
    ElNotification({
      title: '双人协作',
      message: `「${whoDone}」已完成「${stepName}」，请您完成后将一起进入下一步。`,
      type: 'info',
      position: 'bottom-right',
      duration: 8000
    })
    maxShown = Math.max(maxShown, eid)
  }
  sessionStorage.setItem(key, String(maxShown))
}

async function pollGlobalPairSession() {
  if (!authStore.isAuthenticated) return
  try {
    const r = await pairStore.fetchActiveSession()
    if (r?.cancelled && route.path.startsWith('/pair')) {
      cookEntryInviteUi.visible = false
      setPairNavUnlockOnce()
      router.push('/')
    }
    syncCookEntryInviteUi()
    syncPrepHandoffInviteUi()
    syncCollabFirstDoneNotify()
  } catch {
    /* ignore */
  }
}

function startGlobalPairSessionPoll() {
  stopGlobalPairSessionPoll()
  pollGlobalPairSession()
  globalPairSessionTimer = setInterval(() => {
    pollGlobalPairSession()
  }, 2500)
}

function stopGlobalPairSessionPoll() {
  if (globalPairSessionTimer) {
    clearInterval(globalPairSessionTimer)
    globalPairSessionTimer = null
  }
}

async function ackCookEntryInvite() {
  try {
    await pairStore.cookInviteAck()
    cookEntryInviteUi.visible = false
    ElMessage.success('已会合，进入双人做菜')
    router.push('/pair/session')
  } catch (error) {
    ElMessage.error(error?.response?.data?.error || '确认失败')
  }
}

async function ackPrepHandoff() {
  try {
    await pairStore.prepHandoffAck()
    prepHandoffInviteUi.visible = false
    ElMessage.success('已进入烹饪大步骤')
    if (!route.path.startsWith('/pair/session')) {
      router.push('/pair/session')
    }
  } catch (error) {
    ElMessage.error(error?.response?.data?.error || '确认失败')
  }
}
function handleLogout() {
  authStore.logout()
}

function warnPairNavLocked() {
  ElMessage.warning('双人流程进行中，请点击「退出双人模式」确认退出')
}

async function confirmExitPairFlow() {
  try {
    await ElMessageBox.confirm('确定要中断双人模式并返回首页吗？', '退出双人模式', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning'
    })
  } catch {
    return
  }
  const sid = pairStore.session?.sessionId
  const st = String(pairStore.session?.status || '')
  const abortable = ['awaiting_roles', 'awaiting_partner_confirm', 'active'].includes(st)
  if (sid && abortable) {
    try {
      await pairModeService.abortPairFlow(sid)
    } catch (error) {
      ElMessage.error(error?.response?.data?.error || '中断会话失败')
      return
    }
  }
  pairStore.stopSessionPolling()
  stopGlobalPairSessionPoll()
  pairStore.clearSession()
  cookEntryInviteUi.visible = false
  prepHandoffInviteUi.visible = false
  setPairNavUnlockOnce()
  try {
    await router.push('/')
  } catch {
    /* navigation duplicated or aborted */
  }
  if (authStore.isAuthenticated) {
    startGlobalPairSessionPoll()
  }
  ElMessage.success('已退出双人模式')
}

async function handleUserCommand(command) {
  const locked = route.matched.some((r) => r.meta.pairFlowLocked)
  if (locked && typeof command === 'string' && command.startsWith('/')) {
    warnPairNavLocked()
    return
  }
  if (locked && command === 'logout') {
    handleLogout()
    setPairNavUnlockOnce()
    router.push('/').catch(() => {})
    return
  }
  if (command === 'upload-avatar') {
    if (!authStore.isAuthenticated) {
      if (route.matched.some((r) => r.meta.pairFlowLocked)) {
        ElMessage.warning('双人流程进行中，请先退出双人模式')
        return
      }
      ElMessage.warning('请先登录后再设置头像')
      router.push('/login')
      return
    }
    avatarInputRef.value?.click()
    return
  }
  if (command === 'logout') {
    handleLogout()
    router.push('/')
    return
  }
  if (typeof command === 'string' && command.startsWith('/')) {
    router.push(command)
  }
}

function handleAvatarFileChange(event) {
  const file = event.target?.files?.[0]
  if (!file) return
  if (!file.type.startsWith('image/')) {
    ElMessage.warning('请选择图片文件')
    return
  }
  if (file.size > 2 * 1024 * 1024) {
    ElMessage.warning('头像大小不能超过 2MB')
    return
  }
  const reader = new FileReader()
  reader.onload = () => {
    avatarDataUrl.value = String(reader.result || '')
    localStorage.setItem('user-avatar', avatarDataUrl.value)
    ElMessage.success('头像已更新')
  }
  reader.readAsDataURL(file)
  event.target.value = ''
}

function openHelpDialog() {
  helpDialogVisible.value = true
}

function maybeShowHomeHelpDialog() {
  if (route.path !== '/') return
  if (localStorage.getItem(HOME_HELP_SHOWN_KEY) === '1') return
  helpDialogVisible.value = true
  localStorage.setItem(HOME_HELP_SHOWN_KEY, '1')
}

onMounted(() => {
  recipesStore.loadRecipes()
  window.addEventListener('home-mode-change', syncHomeMode)
  maybeShowHomeHelpDialog()
  startPairInvitePolling()
  if (authStore.isAuthenticated) {
    startGlobalPairSessionPoll()
  }
})

watch(
  () => cookEntryInviteUi.visible,
  (vis) => {
    stopCookEntryCountdown()
    if (!vis) return
    cookEntryCountTimer = setInterval(() => {
      const d = cookEntryInviteUi.deadlineTs
      if (!d) return
      cookEntryInviteUi.countdown = Math.max(0, Math.ceil((d - Date.now()) / 1000))
    }, 1000)
  }
)

watch(
  () => {
    const evs = pairStore.session?.events
    if (!evs?.length) return ''
    const last = evs[evs.length - 1]
    return `${pairStore.session?.sessionId || ''}:${last?.id || ''}:${last?.eventType || ''}`
  },
  () => {
    syncPrepHandoffInviteUi()
    syncCollabFirstDoneNotify()
  }
)

onUnmounted(() => {
  window.removeEventListener('home-mode-change', syncHomeMode)
  stopPairInvitePolling()
  stopGlobalPairSessionPoll()
  stopCookEntryCountdown()
})

function syncHomeMode() {
  isTakeoutMode.value = localStorage.getItem('home-mode') === 'takeout'
}

watch(
  () => route.path,
  () => {
    maybeShowHomeHelpDialog()
  }
)

watch(
  () => authStore.isAuthenticated,
  (authed) => {
    if (!authed) {
      incomingPairInvite.value = null
      pairInviteDialogVisible.value = false
      stopPairInvitePolling()
      stopGlobalPairSessionPoll()
      cookEntryInviteUi.visible = false
      prepHandoffInviteUi.visible = false
      pairStore.clearSession()
      return
    }
    startPairInvitePolling()
    startGlobalPairSessionPoll()
  }
)

async function pollPairInviteInbox() {
  if (!authStore.isAuthenticated) return
  if (pairInviteDialogVisible.value) return
  try {
    const data = await pairModeService.getInvitationInbox()
    const invites = data.invites || []
    if (invites.length > 0) {
      incomingPairInvite.value = invites[0]
      pairInviteDialogVisible.value = true
    }
  } catch (error) {
    // ignore invite polling failures
  }
}

function startPairInvitePolling() {
  stopPairInvitePolling()
  pollPairInviteInbox()
  pairInviteTimer = setInterval(() => {
    pollPairInviteInbox()
  }, 3000)
}

function stopPairInvitePolling() {
  if (pairInviteTimer) {
    clearInterval(pairInviteTimer)
    pairInviteTimer = null
  }
}

async function respondPairInvite(action) {
  if (!incomingPairInvite.value) return
  try {
    await pairModeService.respondInvitation(incomingPairInvite.value.inviteCode, action, {})
    pairInviteDialogVisible.value = false
    incomingPairInvite.value = null
    if (action === 'accept') {
      ElMessage.success('已接受邀请，进入双人流程')
      router.push(postTeamPairEntryPath())
    } else {
      ElMessage.info('已拒绝邀请')
    }
  } catch (error) {
    ElMessage.error(error?.response?.data?.error || '处理邀请失败')
    pairInviteDialogVisible.value = false
    incomingPairInvite.value = null
  }
}

</script>

<style scoped>
.app {
  min-height: 100vh;
  position: relative;
}

.background-overlay {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background-image:
    radial-gradient(1200px 600px at 15% 20%, rgba(255, 111, 159, 0.18), transparent 60%),
    radial-gradient(900px 520px at 85% 25%, rgba(64, 158, 255, 0.14), transparent 60%),
    radial-gradient(1000px 700px at 50% 85%, rgba(255, 206, 86, 0.10), transparent 65%),
    linear-gradient(180deg, rgba(255, 248, 251, 0.96), rgba(255, 248, 251, 0.90));
  opacity: 0.2;
  background-color: #fff8fb;
  background-blend-mode: lighten;
  z-index: 0;
  pointer-events: none;
}

.content-wrapper {
  position: relative;
  z-index: 1;
}

.header {
  background: rgba(255, 248, 251, 0.92);
  box-shadow: 0 6px 20px rgba(255, 143, 177, 0.16);
  position: sticky;
  top: 0;
  z-index: 100;
  backdrop-filter: blur(10px);
}

.header-content {
  max-width: 1400px;
  margin: 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 100%;
  padding: 0 20px;
}

.logo {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 24px;
  font-weight: bold;
  color: #ff6f9f;
  text-shadow: 0 2px 8px rgba(255, 143, 177, 0.2);
  text-decoration: none;
}

.logo--static {
  cursor: not-allowed;
  opacity: 0.85;
  user-select: none;
}

.pair-exit-btn {
  flex-shrink: 0;
}

.nav {
  display: flex;
  gap: 30px;
}

.nav-right {
  display: flex;
  align-items: center;
  gap: 14px;
}

.nav a {
  text-decoration: none;
  color: #6f6070;
  font-size: 16px;
  padding: 8px 16px;
  border-radius: 999px;
  transition: all 0.3s;
  position: relative;
  background: rgba(255, 255, 255, 0.7);
}

.nav a:hover {
  color: #ff6f9f;
  background: #ffeef5;
  transform: translateY(-1px);
}

.nav a.router-link-active {
  color: #ff6f9f;
  background: #ffe3ef;
}

.nav-item--disabled {
  font-size: 16px;
  padding: 8px 16px;
  border-radius: 999px;
  color: #b8a8b5;
  background: rgba(255, 255, 255, 0.45);
  cursor: not-allowed;
  user-select: none;
}

.user-info {
  color: #409eff;
  font-weight: 500;
  margin-right: 10px;
}

.user-center {
  display: flex;
  align-items: center;
}

.avatar-btn {
  cursor: pointer;
  border-radius: 999px;
  padding: 2px;
  transition: all 0.2s ease;
}

.avatar-btn:hover {
  background: #ffeef5;
}

.avatar {
  background: #ffffff;
  color: #b4bac3;
  border: 1px solid #e4e7ed;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
}

.hidden-file-input {
  display: none;
}

.help-nav-btn,
.wallet-nav-btn {
  width: 38px;
  height: 38px;
  border-radius: 999px;
  border: 1px solid #e4e7ed;
  background: #ffffff;
  color: #9aa1ab;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
  flex-shrink: 0;
  text-decoration: none;
}

.help-nav-btn {
  font-size: 24px;
  line-height: 1;
  font-weight: 700;
}

.wallet-nav-btn:hover,
.help-nav-btn:hover {
  color: #8f96a0;
  border-color: #dcdfe6;
  background: #ffffff;
}

.wallet-nav-btn.router-link-active {
  color: #409eff;
  border-color: #c6e2ff;
  background: #ecf5ff;
}

.nav .el-button {
  padding: 8px 16px;
  border-radius: 20px;
  transition: all 0.3s;
}

.nav .el-button:hover {
  background: #ecf5ff;
}

.main {
  max-width: 1400px;
  margin: 0 auto;
  padding: 20px;
  width: 100%;
}

.route-fallback {
  min-height: 240px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #606266;
  background: rgba(255, 255, 255, 0.78);
  border-radius: 16px;
  box-shadow: 0 6px 18px rgba(255, 143, 177, 0.14);
}

.help-content {
  max-height: 68vh;
  overflow-y: auto;
  padding-right: 6px;
  color: #4f4250;
  line-height: 1.7;
}

.help-content h3 {
  margin: 0 0 8px;
  color: #ff6f9f;
}

.help-content h4 {
  margin: 16px 0 6px;
  color: #7b6c7b;
  font-size: 15px;
}

.help-content p {
  margin: 0;
}

.help-content ul {
  margin: 0;
  padding-left: 20px;
}

.help-content li {
  margin: 3px 0;
}

.cook-entry-invite-pop {
  position: fixed;
  right: 20px;
  bottom: 20px;
  z-index: 4000;
  width: min(320px, calc(100vw - 40px));
  padding: 14px 16px;
  background: #ffffff;
  border-radius: 12px;
  box-shadow: 0 8px 28px rgba(0, 0, 0, 0.14);
  border: 1px solid #ebeef5;
}

.cook-entry-invite-head {
  margin: 0 0 8px;
  font-size: 15px;
  font-weight: 600;
  color: #303133;
}

.cook-entry-invite-msg {
  margin: 0 0 8px;
  font-size: 13px;
  color: #606266;
  line-height: 1.5;
}

.cook-entry-invite-count {
  margin: 0 0 10px;
  font-size: 12px;
  color: #909399;
}

</style>
