/** 与主标签共享登录态；新标签页 sessionStorage 为空时回退 localStorage */
export function readStoredToken() {
  return sessionStorage.getItem('token') || localStorage.getItem('token') || ''
}

export const getAuthHeader = () => {
  const token = readStoredToken()
  return token ? { Authorization: `Bearer ${token}` } : {}
}
