/** 避免把请求发到 Vite 端口或缺少 /api 前缀导致整页 404（无 JSON error） */
function normalizeApiUrl(raw) {
  const v = String(raw ?? '').trim()
  if (!v) return 'http://localhost:5000/api'
  const noTrail = v.replace(/\/+$/, '')
  if (noTrail.endsWith('/api')) return noTrail
  if (/^https?:\/\/[^/]+$/i.test(noTrail)) return `${noTrail}/api`
  return noTrail
}

export const API_URL = normalizeApiUrl(import.meta.env.VITE_API_URL || 'http://localhost:5000/api')
export const AUTH_URL = `${API_URL}/auth`