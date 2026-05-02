<template>
  <div class="auth-container">
    <h2>{{ step === 1 ? '注册' : '偏好设置' }}</h2>

    <form v-if="step === 1" @submit.prevent="handleRegister">
      <div class="form-group">
        <label for="username">用户名</label>
        <input type="text" id="username" v-model="form.username" required minlength="3" maxlength="20">
        <div v-if="errors.username" class="error-message">{{ errors.username }}</div>
      </div>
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
        {{ loading ? '注册中...' : '注册' }}
      </button>
    </form>

    <form v-else @submit.prevent="handleSavePreferences">
      <div class="success-message">注册成功，请设置饮食偏好</div>
      <div class="form-group">
        <label for="spiceLevel">辣度偏好</label>
        <select id="spiceLevel" v-model.number="form.spiceLevel">
          <option :value="0">不吃辣</option>
          <option :value="1">微辣</option>
          <option :value="2">中辣</option>
          <option :value="3">重辣</option>
        </select>
      </div>
      <div class="form-group checkbox-group">
        <label class="single-checkbox">
          <input type="checkbox" v-model="form.isVegetarian">
          我是素食主义者
        </label>
      </div>
      <div class="form-group">
        <label>过敏原（可多选）</label>
        <div class="allergen-options">
          <label v-for="item in allergenOptions" :key="item" class="checkbox-inline">
            <input type="checkbox" v-model="form.allergens" :value="item">
            {{ item }}
          </label>
        </div>
      </div>
      <div v-if="error" class="error">{{ error }}</div>
      <button type="submit" :disabled="loading">
        {{ loading ? '保存中...' : '保存偏好并进入' }}
      </button>
      <button type="button" class="ghost-button" :disabled="loading" @click="router.push('/')">
        跳过，稍后设置
      </button>
    </form>

    <p>已有账号？<router-link to="/login">立即登录</router-link></p>
  </div>
</template>

<script setup>
import { ref, reactive } from 'vue';
import { useRouter } from 'vue-router';
import { useAuthStore } from '../../stores/auth';

const router = useRouter();
const authStore = useAuthStore();
const step = ref(1);
const error = ref('');
const loading = ref(false);
const form = reactive({
  username: '',
  email: '',
  password: '',
  spiceLevel: 2,
  isVegetarian: false,
  allergens: []
});
const allergenOptions = ['花生', '坚果', '牛奶', '鸡蛋', '海鲜', '大豆', '小麦'];

const errors = reactive({
  username: '',
  email: '',
  password: ''
});

const validateForm = () => {
  let isValid = true;
  
  // 验证用户名
  if (!form.username.trim()) {
    errors.username = '用户名不能为空';
    isValid = false;
  } else if (form.username.length < 3 || form.username.length > 20) {
    errors.username = '用户名长度应在3-20个字符之间';
    isValid = false;
  } else {
    errors.username = '';
  }
  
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

const handleRegister = async () => {
  error.value = '';
  
  // 表单验证
  if (!validateForm()) {
    return;
  }
  loading.value = true;
  try {
    await authStore.register({
      username: form.username,
      email: form.email,
      password: form.password
    });
    step.value = 2;
  } catch (err) {
    error.value = err.response?.data?.error || '注册失败';
  } finally {
    loading.value = false;
  }
};

const handleSavePreferences = async () => {
  error.value = '';
  loading.value = true;
  try {
    await authStore.savePreferences({
      spiceLevel: form.spiceLevel,
      isVegetarian: form.isVegetarian,
      allergens: form.allergens
    });
    router.push('/');
  } catch (err) {
    error.value = err.response?.data?.error || '偏好保存失败';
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

textarea {
  width: 100%;
  padding: 10px;
  border: 1px solid #ddd;
  border-radius: 4px;
  resize: vertical;
}

select {
  width: 100%;
  padding: 10px;
  border: 1px solid #ddd;
  border-radius: 4px;
}

.checkbox-group {
  margin-top: 0;
}

.success-message {
  margin-bottom: 14px;
  padding: 10px;
  border-radius: 4px;
  background: #f0f9eb;
  color: #67c23a;
  font-size: 14px;
}

.allergen-options {
  margin-top: 6px;
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.checkbox-inline {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 0;
  font-weight: 400;
}

.checkbox-inline input[type="checkbox"] {
  width: auto;
  margin: 0;
  padding: 0;
}

.single-checkbox {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 0;
  font-weight: 400;
}

.single-checkbox input[type="checkbox"] {
  width: auto;
  margin: 0;
  padding: 0;
}

.allergen-empty {
  display: none;
}

.allergen-tag {
  font-size: 12px;
  display: none;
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

.ghost-button {
  margin-top: 10px;
  background: transparent;
  border: 1px solid #dcdfe6;
  color: #606266;
}

.ghost-button:hover {
  background: #f5f7fa;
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

p {
  text-align: center;
  margin-top: 15px;
}
</style>