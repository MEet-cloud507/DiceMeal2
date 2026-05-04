<template>
  <div class="auth-container">
    <h2>登录</h2>
    <form @submit.prevent="handleLogin">
      <div class="form-group">
        <label for="email">邮箱</label>
        <input type="email" id="email" v-model="form.email" required>
        <div v-if="errors.email" class="error-message">{{ errors.email }}</div>
      </div>
      <div class="form-group">
        <label for="password">密码</label>
        <input type="password" id="password" v-model="form.password" required minlength="6">
        <div v-if="errors.password" class="error-message">{{ errors.password }}</div>
      </div>
      <div v-if="error" class="error">{{ error }}</div>
      <button type="submit" :disabled="loading">
        {{ loading ? '登录中...' : '登录' }}
      </button>
    </form>
    <p class="register-hint">没有账户？点击这里<router-link to="/register" class="register-link">注册</router-link></p>
  </div>
</template>

<script setup>
import { ref, reactive } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { useAuthStore } from '../../stores/auth';

const router = useRouter();
const route = useRoute();
const authStore = useAuthStore();
const error = ref('');
const loading = ref(false);
const form = reactive({
  email: '',
  password: ''
});

const errors = reactive({
  email: '',
  password: ''
});

const validateForm = () => {
  let isValid = true;
  
  // 验证邮箱
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!form.email.trim()) {
    errors.email = '邮箱不能为空';
    isValid = false;
  } else if (!emailRegex.test(form.email)) {
    errors.email = '请输入有效的邮箱地址';
    isValid = false;
  } else {
    errors.email = '';
  }
  
  // 验证密码
  if (!form.password) {
    errors.password = '密码不能为空';
    isValid = false;
  } else if (form.password.length < 6) {
    errors.password = '密码长度至少为6个字符';
    isValid = false;
  } else {
    errors.password = '';
  }
  
  return isValid;
};

const handleLogin = async () => {
  error.value = '';
  
  // 表单验证
  if (!validateForm()) {
    return;
  }
  
  loading.value = true;
  try {
    await authStore.login(form);
    const redir = typeof route.query.redirect === 'string' ? route.query.redirect.trim() : '';
    if (redir.startsWith('/') && !redir.startsWith('//')) {
      router.push(redir);
    } else {
      router.push('/');
    }
  } catch (err) {
    error.value = err.response?.data?.error || '登录失败';
  } finally {
    loading.value = false;
  }
};
</script>

<style scoped>
.auth-container {
  max-width: 400px;
  margin: 0 auto;
  padding: 20px;
  background: rgba(255, 255, 255, 0.8);
  border-radius: 8px;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.1);
}

h2 {
  text-align: center;
  margin-bottom: 20px;
}

.form-group {
  margin-bottom: 15px;
}

label {
  display: block;
  margin-bottom: 5px;
  font-weight: 500;
}

input {
  width: 100%;
  padding: 10px;
  border: 1px solid #ddd;
  border-radius: 4px;
}

button {
  width: 100%;
  padding: 10px;
  background: #409EFF;
  color: white;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 16px;
}

button:hover {
  background: #66B1FF;
}

button:disabled {
  background: #C0C4CC;
  cursor: not-allowed;
}

.error {
  color: #F56C6C;
  margin-bottom: 15px;
}

.error-message {
  color: #F56C6C;
  font-size: 12px;
  margin-top: 5px;
}

.register-hint {
  text-align: center;
  margin-top: 15px;
}

.register-link {
  color: #409EFF;
  text-decoration: underline;
  margin-left: 2px;
}
</style>