/**
 * 首页为「不想自己做？」时 (localStorage home-mode=takeout)，组队成功后应先进外卖菜名匹配，再进分工。
 */
export function isTakeoutHomeMode() {
  return typeof localStorage !== 'undefined' && localStorage.getItem('home-mode') === 'takeout'
}

/** 绑定成功 / 邀请被接受后，进入双人流程的下一页 */
export function postTeamPairEntryPath() {
  return isTakeoutHomeMode() ? '/pair/takeout-match' : '/pair/select'
}
