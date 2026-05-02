import { defineStore } from 'pinia'
import { ref } from 'vue'
import { pairModeService } from '../services/pairMode'

export const usePairCookStore = defineStore('pairCook', () => {
  const pair = ref(null)
  const dishes = ref([])
  const selectedDish = ref(null)
  const session = ref(null)
  const space = ref(null)
  const inviteCode = ref('')
  const finishResult = ref(null)
  const record = ref(null)
  const swipeResult = ref(null)
  const pollingTimer = ref(null)

  async function createInvite() {
    const data = await pairModeService.invite()
    inviteCode.value = data.inviteCode
    return data
  }

  async function bind(payload) {
    pair.value = await pairModeService.bind(payload)
    return pair.value
  }

  async function loadDishes() {
    const data = await pairModeService.recommendDishes()
    dishes.value = data.dishes || []
    return dishes.value
  }

  async function selectDish(dish) {
    selectedDish.value = dish
    return dish
  }

  async function createSession() {
    const dish = selectedDish.value || { id: 'pair-default', name: '双人协作' }
    session.value = await pairModeService.createSession({
      dishId: dish.id,
      dishName: dish.name
    })
    return session.value
  }

  function clearSession() {
    session.value = null
    selectedDish.value = null
    dishes.value = []
  }

  async function swipeDish(dishId, action) {
    swipeResult.value = await pairModeService.swipe({ dishId, action })
    return swipeResult.value
  }

  async function completeStep(stepNo) {
    if (!session.value?.sessionId) throw new Error('会话不存在')
    const updated = await pairModeService.stepComplete(session.value.sessionId, { stepNo })
    session.value = await pairModeService.getSession(session.value.sessionId)
    return updated
  }

  async function remind(message) {
    if (!session.value?.sessionId) throw new Error('会话不存在')
    const result = await pairModeService.remind(session.value.sessionId, message)
    await refreshSession()
    return result
  }

  async function finish(summary, photoUrl = '') {
    if (!session.value?.sessionId) throw new Error('会话不存在')
    finishResult.value = await pairModeService.finishSession(session.value.sessionId)
    record.value = await pairModeService.createRecord({
      sessionId: session.value.sessionId,
      summary,
      photoUrl
    })
    return { finishResult: finishResult.value, record: record.value }
  }

  async function advanceNextDish() {
    if (!session.value?.sessionId) throw new Error('会话不存在')
    session.value = await pairModeService.nextDish(session.value.sessionId)
    return session.value
  }

  async function loadSpace() {
    try {
      space.value = await pairModeService.getPairSpace()
      return space.value
    } catch (e) {
      if (e?.response?.status === 404) {
        space.value = null
        return null
      }
      throw e
    }
  }

  async function refreshSession() {
    if (!session.value?.sessionId) return null
    session.value = await pairModeService.getSession(session.value.sessionId)
    return session.value
  }

  async function pickSessionRole(role) {
    if (!session.value?.sessionId) throw new Error('会话不存在')
    session.value = await pairModeService.pickSessionRole(session.value.sessionId, role)
    return session.value
  }

  async function confirmSessionRoles() {
    if (!session.value?.sessionId) throw new Error('会话不存在')
    session.value = await pairModeService.confirmSessionRoles(session.value.sessionId)
    return session.value
  }

  async function updateRecipeCart(payload) {
    if (!session.value?.sessionId) throw new Error('会话不存在')
    session.value = await pairModeService.updateRecipeCart(session.value.sessionId, payload)
    return session.value
  }

  async function recommendRecipe(payload) {
    if (!session.value?.sessionId) throw new Error('会话不存在')
    session.value = await pairModeService.recommendRecipe(session.value.sessionId, payload)
    return session.value
  }

  async function updateSessionDish(payload) {
    if (!session.value?.sessionId) throw new Error('会话不存在')
    session.value = await pairModeService.updateSessionDish(session.value.sessionId, payload)
    return session.value
  }

  async function fetchActiveSession() {
    const data = await pairModeService.getActivePairSession()
    if (data?.sessionId) {
      session.value = data
      return { ok: true, data }
    }
    if (!data && session.value?.sessionId) {
      const st = String(session.value.status || '')
      if (['active', 'awaiting_roles', 'awaiting_partner_confirm'].includes(st)) {
        try {
          const check = await pairModeService.getSession(session.value.sessionId)
          if (check?.status === 'cancelled') {
            session.value = null
            stopSessionPolling()
            return { cancelled: true }
          }
        } catch {
          /* ignore */
        }
      }
    }
    return { ok: false, data }
  }

  async function announceCookEntry() {
    if (!session.value?.sessionId) throw new Error('会话不存在')
    session.value = await pairModeService.announceCookEntry(session.value.sessionId)
    return session.value
  }

  async function cookInviteAck() {
    if (!session.value?.sessionId) throw new Error('会话不存在')
    session.value = await pairModeService.cookInviteAck(session.value.sessionId)
    return session.value
  }

  async function cookInviteRemind() {
    if (!session.value?.sessionId) throw new Error('会话不存在')
    session.value = await pairModeService.cookInviteRemind(session.value.sessionId)
    return session.value
  }

  async function cookInviteAbort() {
    if (!session.value?.sessionId) throw new Error('会话不存在')
    session.value = await pairModeService.cookInviteAbort(session.value.sessionId)
    return session.value
  }

  async function updateShoppingList(items) {
    if (!session.value?.sessionId) throw new Error('会话不存在')
    session.value = await pairModeService.updateShoppingList(session.value.sessionId, items)
    return session.value
  }

  async function grocerySkip() {
    if (!session.value?.sessionId) throw new Error('会话不存在')
    session.value = await pairModeService.grocerySkip(session.value.sessionId)
    return session.value
  }

  async function groceryComplete() {
    if (!session.value?.sessionId) throw new Error('会话不存在')
    session.value = await pairModeService.groceryComplete(session.value.sessionId)
    return session.value
  }

  async function postImmersiveSync(payload) {
    if (!session.value?.sessionId) throw new Error('会话不存在')
    session.value = await pairModeService.postImmersiveSync(session.value.sessionId, payload)
    return session.value
  }

  async function prepHandoffAck() {
    if (!session.value?.sessionId) throw new Error('会话不存在')
    session.value = await pairModeService.prepHandoffAck(session.value.sessionId)
    return session.value
  }

  async function showcaseEnter(payload = {}) {
    if (!session.value?.sessionId) throw new Error('会话不存在')
    session.value = await pairModeService.showcaseEnter(session.value.sessionId, payload)
    return session.value
  }

  function startSessionPolling(intervalMs = 3000) {
    stopSessionPolling()
    pollingTimer.value = setInterval(() => {
      refreshSession().catch(() => {})
    }, intervalMs)
  }

  function stopSessionPolling() {
    if (pollingTimer.value) {
      clearInterval(pollingTimer.value)
      pollingTimer.value = null
    }
  }

  return {
    pair,
    dishes,
    selectedDish,
    session,
    space,
    inviteCode,
    finishResult,
    record,
    swipeResult,
    createInvite,
    bind,
    loadDishes,
    selectDish,
    swipeDish,
    createSession,
    clearSession,
    completeStep,
    remind,
    finish,
    advanceNextDish,
    loadSpace,
    refreshSession,
    pickSessionRole,
    confirmSessionRoles,
    updateRecipeCart,
    recommendRecipe,
    updateSessionDish,
    fetchActiveSession,
    announceCookEntry,
    cookInviteAck,
    cookInviteRemind,
    cookInviteAbort,
    updateShoppingList,
    grocerySkip,
    groceryComplete,
    postImmersiveSync,
    prepHandoffAck,
    showcaseEnter,
    startSessionPolling,
    stopSessionPolling
  }
})
