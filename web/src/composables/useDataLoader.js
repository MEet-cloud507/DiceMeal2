import { onMounted, watch } from 'vue';
import { useAuthStore } from '../stores/auth';

export function useDataLoader(loadFunction) {
  const authStore = useAuthStore();

  const safeLoad = async () => {
    try {
      await loadFunction();
    } catch (error) {
      console.error('页面数据加载失败:', error);
    }
  };
  
  watch(
    () => authStore.isAuthenticated,
    async () => {
      await safeLoad();
    }
  );
  
  onMounted(async () => {
    await safeLoad();
  });
}
