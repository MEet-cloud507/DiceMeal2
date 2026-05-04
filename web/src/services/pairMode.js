import axios from 'axios'
import { API_URL } from './config'
import { getAuthHeader } from './http'

function withAuth() {
  return { headers: getAuthHeader() }
}

export const pairModeService = {
  invite() {
    return axios.post(`${API_URL}/pair/invite`, {}, withAuth()).then((res) => res.data)
  },
  inviteUser(payload) {
    return axios.post(`${API_URL}/pair/invite`, payload, withAuth()).then((res) => res.data)
  },
  bind(payload) {
    return axios.post(`${API_URL}/pair/bind`, payload, withAuth()).then((res) => res.data)
  },
  updateRelationType(payload) {
    return axios.patch(`${API_URL}/pair/relation-type`, payload, withAuth()).then((res) => res.data)
  },
  recommendDishes() {
    return axios.get(`${API_URL}/dishes/recommend`, withAuth()).then((res) => res.data)
  },
  swipe(payload) {
    return axios.post(`${API_URL}/match/swipe`, payload, withAuth()).then((res) => res.data)
  },
  addBlacklist(dishId) {
    return axios.post(`${API_URL}/dishes/blacklist`, { dishId }, withAuth()).then((res) => res.data)
  },
  checkBlacklist(dishId) {
    return axios.get(`${API_URL}/dishes/blacklist/check`, {
      ...withAuth(),
      params: { dishId }
    }).then((res) => res.data)
  },
  useCard() {
    return axios.post(`${API_URL}/cards/use`, {}, withAuth()).then((res) => res.data)
  },
  createSession(payload) {
    return axios.post(`${API_URL}/sessions`, payload, withAuth()).then((res) => res.data)
  },
  getSession(id) {
    return axios.get(`${API_URL}/sessions/${id}`, withAuth()).then((res) => res.data)
  },
  pickSessionRole(sessionId, role) {
    return axios.post(`${API_URL}/sessions/${sessionId}/role-pick`, { role }, withAuth()).then((res) => res.data)
  },
  confirmSessionRoles(sessionId) {
    return axios.post(`${API_URL}/sessions/${sessionId}/roles-confirm`, {}, withAuth()).then((res) => res.data)
  },
  updateRecipeCart(sessionId, payload) {
    return axios.post(`${API_URL}/sessions/${sessionId}/recipe-cart`, payload, withAuth()).then((res) => res.data)
  },
  recommendRecipe(sessionId, payload) {
    return axios.post(`${API_URL}/sessions/${sessionId}/recipe-recommend`, payload, withAuth()).then((res) => res.data)
  },
  updateSessionDish(sessionId, payload) {
    // POST：与 PATCH 等价；部分环境对 PATCH 返回 404，改用 POST 更稳
    return axios.post(`${API_URL}/sessions/${sessionId}/dish`, payload, withAuth()).then((res) => res.data)
  },
  getActivePairSession() {
    return axios.get(`${API_URL}/pair/active-session`, withAuth()).then((res) => res.data)
  },
  announceCookEntry(sessionId) {
    return axios.post(`${API_URL}/sessions/${sessionId}/announce-cook-entry`, {}, withAuth()).then((res) => res.data)
  },
  cookInviteAck(sessionId) {
    return axios.post(`${API_URL}/sessions/${sessionId}/cook-invite-ack`, {}, withAuth()).then((res) => res.data)
  },
  cookInviteRemind(sessionId) {
    return axios.post(`${API_URL}/sessions/${sessionId}/cook-invite-remind`, {}, withAuth()).then((res) => res.data)
  },
  cookInviteAbort(sessionId) {
    return axios.post(`${API_URL}/sessions/${sessionId}/cook-invite-abort`, {}, withAuth()).then((res) => res.data)
  },
  abortPairFlow(sessionId) {
    return axios.post(`${API_URL}/sessions/${sessionId}/abort-pair-flow`, {}, withAuth()).then((res) => res.data)
  },
  updateShoppingList(sessionId, items) {
    return axios.post(`${API_URL}/sessions/${sessionId}/shopping-list`, { items }, withAuth()).then((res) => res.data)
  },
  grocerySkip(sessionId) {
    return axios.post(`${API_URL}/sessions/${sessionId}/grocery-skip`, {}, withAuth()).then((res) => res.data)
  },
  groceryComplete(sessionId) {
    return axios.post(`${API_URL}/sessions/${sessionId}/grocery-complete`, {}, withAuth()).then((res) => res.data)
  },
  postImmersiveSync(sessionId, payload) {
    return axios.post(`${API_URL}/sessions/${sessionId}/immersive-sync`, payload, withAuth()).then((res) => res.data)
  },
  prepHandoffAck(sessionId) {
    return axios.post(`${API_URL}/sessions/${sessionId}/prep-handoff-ack`, {}, withAuth()).then((res) => res.data)
  },
  showcaseEnter(sessionId, payload = {}) {
    return axios.post(`${API_URL}/sessions/${sessionId}/showcase-enter`, payload, withAuth()).then((res) => res.data)
  },
  stepComplete(id, payload) {
    return axios.post(`${API_URL}/sessions/${id}/step-complete`, payload, withAuth()).then((res) => res.data)
  },
  remind(id, message) {
    return axios.post(`${API_URL}/sessions/${id}/remind`, { message }, withAuth()).then((res) => res.data)
  },
  finishSession(id) {
    return axios.post(`${API_URL}/sessions/${id}/finish`, {}, withAuth()).then((res) => res.data)
  },
  nextDish(sessionId) {
    return axios.post(`${API_URL}/sessions/${sessionId}/next-dish`, {}, withAuth()).then((res) => res.data)
  },
  createRecord(payload) {
    return axios.post(`${API_URL}/records`, payload, withAuth()).then((res) => res.data)
  },
  getPairSpace() {
    return axios.get(`${API_URL}/pair/space`, withAuth()).then((res) => res.data)
  },
  getCardWallet() {
    return axios.get(`${API_URL}/pair/card-wallet`, withAuth()).then((res) => res.data)
  },
  getTakeoutMatchState() {
    return axios.get(`${API_URL}/pair/takeout-match`, withAuth()).then((res) => res.data)
  },
  postTakeoutMatchPicks(picks) {
    return axios.post(`${API_URL}/pair/takeout-match/picks`, { picks }, withAuth()).then((res) => res.data)
  },
  resetTakeoutMatchRound() {
    return axios.post(`${API_URL}/pair/takeout-match/reset`, {}, withAuth()).then((res) => res.data)
  },
  getIntimacyFeed(slotId) {
    return axios
      .get(`${API_URL}/pair/intimacy/feed`, {
        params: { slot: slotId },
        headers: getAuthHeader()
      })
      .then((res) => res.data)
  },
  getPairCards() {
    return axios.get(`${API_URL}/pair/cards`, withAuth()).then((res) => res.data)
  },
  getInvitationInbox() {
    return axios.get(`${API_URL}/pair/invitations/inbox`, withAuth()).then((res) => res.data)
  },
  getInvitationStatus(inviteCode) {
    return axios.get(`${API_URL}/pair/invitations/${inviteCode}`, withAuth()).then((res) => res.data)
  },
  respondInvitation(inviteCode, action, extra = {}) {
    return axios
      .post(`${API_URL}/pair/invitations/${inviteCode}/respond`, { action, ...extra }, withAuth())
      .then((res) => res.data)
  },
  patchPartnerDisplayNote(payload) {
    return axios.patch(`${API_URL}/pair/partner-display-note`, payload, withAuth()).then((res) => res.data)
  },
  unbindPair() {
    return axios.post(`${API_URL}/pair/unbind`, {}, withAuth()).then((res) => res.data)
  },
  trackEvent(payload) {
    return axios.post(`${API_URL}/analytics/events`, payload, withAuth()).then((res) => res.data)
  },
  enterPairMode(payload) {
    return axios.post(`${API_URL}/analytics/pair-enter`, payload, withAuth()).then((res) => res.data)
  }
}
