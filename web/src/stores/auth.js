import { defineStore } from 'pinia'
import { register, login, logout, getCurrentUser, getProfile, updatePreferences } from '../services/auth'
import { readStoredToken } from '../services/http'
import { useUserStore } from './user'

export const useAuthStore = defineStore('auth', {
  state: () => ({
    user: getCurrentUser(),
    token: readStoredToken() || null,
    loading: false,
    error: null
  }),
  getters: {
    isAuthenticated: (state) => !!state.token && !!state.user
  },
  actions: {
    async handleAuthSuccess(data) {
      this.user = data.user
      this.token = data.token
      const userJson = JSON.stringify(data.user)
      sessionStorage.setItem('token', data.token)
      sessionStorage.setItem('user', userJson)
      localStorage.setItem('token', data.token)
      localStorage.setItem('user', userJson)

      const userStore = useUserStore()
      await userStore.loadFavorites()
    },
    async register(userData) {
      this.loading = true;
      try {
        const data = await register(userData);
        await this.handleAuthSuccess(data);
        return data;
      } catch (error) {
        this.error = error.response?.data?.error || '注册失败';
        throw error;
      } finally {
        this.loading = false;
      }
    },
    async login(userData) {
      this.loading = true;
      try {
        const data = await login(userData);
        await this.handleAuthSuccess(data);
        return data;
      } catch (error) {
        this.error = error.response?.data?.message || error.response?.data?.error || '登录失败';
        throw error;
      } finally {
        this.loading = false;
      }
    },
    logout() {
      logout()
      this.user = null
      this.token = null

      const userStore = useUserStore()
      userStore.favorites = []
      localStorage.removeItem('favorites')
    },
    /** 与 sessionStorage / localStorage 对齐（迁移 legacy 或新标签后调用） */
    rehydrateFromStorage() {
      const t = readStoredToken()
      this.token = t || null
      this.user = getCurrentUser()
    },
    async refreshProfile() {
      if (!readStoredToken()) return null
      const profile = await getProfile()
      this.user = profile
      const j = JSON.stringify(profile)
      sessionStorage.setItem('user', j)
      localStorage.setItem('user', j)
      return profile
    },
    async savePreferences(preferences) {
      const profile = await updatePreferences(preferences)
      this.user = profile
      const j = JSON.stringify(profile)
      sessionStorage.setItem('user', j)
      localStorage.setItem('user', j)
      return profile
    }
  }
})
