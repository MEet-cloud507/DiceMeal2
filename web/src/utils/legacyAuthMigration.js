/** 将旧版 localStorage 中的 token/user 迁入 sessionStorage（仅当 session 为空时） */
export function migrateLegacyAuthStorage() {
  const sessionToken = sessionStorage.getItem('token')
  const legacyToken = localStorage.getItem('token')
  const sessionUser = sessionStorage.getItem('user')
  const legacyUser = localStorage.getItem('user')
  if (!sessionToken && legacyToken) {
    sessionStorage.setItem('token', legacyToken)
  }
  if (!sessionUser && legacyUser) {
    sessionStorage.setItem('user', legacyUser)
  }
}
