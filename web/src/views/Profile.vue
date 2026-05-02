<template>
  <div class="profile">
    <div class="card">
      <h2>用户中心</h2>
      <p class="desc">你可以在这里调整饮食偏好。系统会基于你的设置进行更个性化的推荐与决策。</p>

      <div class="section">
        <h3>基础偏好</h3>
        <div class="form-group">
          <label>辣度偏好</label>
          <el-select v-model="form.spiceLevel" placeholder="请选择">
            <el-option label="不吃辣" :value="0" />
            <el-option label="微辣" :value="1" />
            <el-option label="中辣" :value="2" />
            <el-option label="重辣" :value="3" />
          </el-select>
        </div>
        <div class="form-group vegetarian-group">
          <el-checkbox v-model="form.isVegetarian">素食主义者</el-checkbox>
        </div>
      </div>

      <div class="section">
        <h3>健康约束</h3>
        <div class="form-group">
          <label>过敏原（手动输入，系统自动识别）</label>
          <el-input
            v-model="allergenInput"
            type="textarea"
            :rows="3"
            placeholder="例如：我对花生、牛奶和虾过敏；不能吃坚果"
            @blur="recognizeAllergens"
          />
          <div class="allergen-actions">
            <el-button size="small" @click="recognizeAllergens">识别过敏原</el-button>
            <span class="allergen-hint">支持中英文关键词与自然语言描述</span>
          </div>
          <div class="tag-list">
            <el-tag
              v-for="item in form.allergens"
              :key="item"
              closable
              @close="removeAllergen(item)"
            >
              {{ item }}
            </el-tag>
            <span v-if="form.allergens.length === 0" class="allergen-empty">尚未识别到过敏原</span>
          </div>
        </div>
        <div class="form-group">
          <label>不喜欢食材（可多选）</label>
          <el-select v-model="form.dislikedIngredients" multiple filterable allow-create default-first-option placeholder="请选择">
            <el-option v-for="item in dislikedIngredientOptions" :key="item" :label="item" :value="item" />
          </el-select>
        </div>
      </div>

      <div class="section">
        <h3>推荐偏好</h3>
        <div class="grid two">
          <div class="form-group">
            <label>偏好菜系（可多选）</label>
            <el-select v-model="form.cuisinePreferences" multiple filterable allow-create default-first-option placeholder="请选择">
              <el-option v-for="item in cuisineOptions" :key="item" :label="item" :value="item" />
            </el-select>
          </div>
          <div class="form-group budget-group">
            <label>预算档位</label>
            <el-radio-group v-model="form.budgetLevel">
              <el-radio-button label="low">低预算</el-radio-button>
              <el-radio-button label="medium">中预算</el-radio-button>
              <el-radio-button label="high">高预算</el-radio-button>
            </el-radio-group>
          </div>
        </div>
        <div class="grid two">
          <div class="form-group">
            <label>偏好烹饪方式（可多选）</label>
            <el-select v-model="form.preferredCookingMethods" multiple filterable allow-create default-first-option placeholder="请选择">
              <el-option v-for="item in cookingMethodOptions" :key="item" :label="item" :value="item" />
            </el-select>
          </div>
          <div class="form-group">
            <label>可用厨具（可多选）</label>
            <el-select v-model="form.toolsAvailable" multiple filterable allow-create default-first-option placeholder="请选择">
              <el-option v-for="item in toolOptions" :key="item" :label="item" :value="item" />
            </el-select>
          </div>
        </div>
      </div>

      <div class="section">
        <h3>场景模式</h3>
        <div class="grid three">
          <el-switch v-model="form.scenarioPreferences.weekdayQuickMeal" active-text="工作日快手" />
          <el-switch v-model="form.scenarioPreferences.weekendExplore" active-text="周末探索" />
          <el-switch v-model="form.scenarioPreferences.fitnessMode" active-text="健身饮食" />
        </div>
      </div>

      <div class="section">
        <div class="taste-header">
          <h3>口味权重</h3>
          <div class="preset-actions">
            <el-button size="small" @click="applyTastePreset('balanced')">均衡</el-button>
            <el-button size="small" @click="applyTastePreset('light')">清淡</el-button>
            <el-button size="small" @click="applyTastePreset('spicy')">重口</el-button>
          </div>
        </div>
        <div class="taste-grid">
          <div v-for="item in tasteItems" :key="item.key" class="taste-item">
            <label>{{ item.label }}</label>
            <el-slider v-model="form.tasteWeights[item.key]" :min="0" :max="1" :step="0.1" show-input />
          </div>
        </div>
      </div>

      <div class="section">
        <el-switch v-model="sfxEnabled" active-text="开启音效反馈" inactive-text="关闭音效反馈" />
      </div>

      <div class="actions">
        <el-button type="primary" :loading="saving" @click="save">保存偏好</el-button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { reactive, ref, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { useAuthStore } from '../stores/auth'
import { isSfxEnabled, setSfxEnabled } from '../utils/sfx'

const authStore = useAuthStore()
const saving = ref(false)
const sfxEnabled = ref(true)
const allergenInput = ref('')
const cuisineOptions = ['川菜', '粤菜', '湘菜', '鲁菜', '淮扬菜', '东北菜', '西式', '日式', '韩式']
const dislikedIngredientOptions = ['香菜', '葱', '蒜', '姜', '内脏', '肥肉', '茄子']
const cookingMethodOptions = ['清炒', '炖煮', '蒸', '煎', '炸', '烤', '凉拌']
const toolOptions = ['炒锅', '蒸锅', '烤箱', '空气炸锅', '微波炉', '高压锅']
const tasteItems = [
  { key: 'spicy', label: '辣味' },
  { key: 'sour', label: '酸味' },
  { key: 'sweet', label: '甜味' },
  { key: 'salty', label: '咸味' },
  { key: 'umami', label: '鲜味' },
  { key: 'light', label: '清淡' }
]
const allergenKeywordMap = {
  peanut: ['peanut', 'peanuts', '花生'],
  nuts: ['nuts', 'nut', 'tree nut', '坚果', '核桃', '腰果', '杏仁', '榛子', '开心果'],
  milk: ['milk', 'dairy', '奶', '牛奶', '乳制品'],
  egg: ['egg', 'eggs', '鸡蛋', '蛋类'],
  seafood: ['seafood', 'shrimp', 'crab', 'fish', 'shellfish', '海鲜', '虾', '蟹', '贝类', '鱼类'],
  soy: ['soy', 'soybean', 'tofu', '豆制品', '黄豆', '大豆', '豆腐'],
  wheat: ['wheat', 'gluten', '面粉', '小麦', '麸质']
}

const form = reactive({
  spiceLevel: 2,
  isVegetarian: false,
  allergens: [],
  cuisinePreferences: [],
  dislikedIngredients: [],
  preferredCookingMethods: [],
  toolsAvailable: [],
  budgetLevel: 'medium',
  scenarioPreferences: {
    weekdayQuickMeal: true,
    weekendExplore: true,
    fitnessMode: false
  },
  tasteWeights: {
    spicy: 0.5,
    sour: 0.5,
    sweet: 0.5,
    salty: 0.5,
    umami: 0.5,
    light: 0.5
  }
})

onMounted(async () => {
  sfxEnabled.value = isSfxEnabled()
  try {
    const profile = await authStore.refreshProfile()
    const prefs = profile?.preferences || {}
    form.spiceLevel = Number(prefs.spiceLevel ?? 2)
    form.isVegetarian = Boolean(prefs.isVegetarian)
    form.allergens = Array.isArray(prefs.allergens) ? prefs.allergens : []
    allergenInput.value = form.allergens.join(', ')
    form.cuisinePreferences = Array.isArray(prefs.cuisinePreferences) ? prefs.cuisinePreferences : []
    form.dislikedIngredients = Array.isArray(prefs.dislikedIngredients) ? prefs.dislikedIngredients : []
    form.preferredCookingMethods = Array.isArray(prefs.preferredCookingMethods) ? prefs.preferredCookingMethods : []
    form.toolsAvailable = Array.isArray(prefs.toolsAvailable) ? prefs.toolsAvailable : []
    form.budgetLevel = ['low', 'medium', 'high'].includes(prefs.budgetLevel) ? prefs.budgetLevel : 'medium'
    form.scenarioPreferences.weekdayQuickMeal = prefs?.scenarioPreferences?.weekdayQuickMeal !== false
    form.scenarioPreferences.weekendExplore = prefs?.scenarioPreferences?.weekendExplore !== false
    form.scenarioPreferences.fitnessMode = Boolean(prefs?.scenarioPreferences?.fitnessMode)
    const weights = prefs?.tasteWeights || {}
    tasteItems.forEach((item) => {
      const value = Number(weights[item.key])
      form.tasteWeights[item.key] = Number.isNaN(value) ? 0.5 : Math.max(0, Math.min(1, value))
    })
  } catch (_error) {
    ElMessage.error('加载用户偏好失败')
  }
})

function applyTastePreset(type) {
  if (type === 'light') {
    form.tasteWeights.spicy = 0.2
    form.tasteWeights.sour = 0.4
    form.tasteWeights.sweet = 0.3
    form.tasteWeights.salty = 0.3
    form.tasteWeights.umami = 0.7
    form.tasteWeights.light = 0.9
    return
  }
  if (type === 'spicy') {
    form.tasteWeights.spicy = 0.9
    form.tasteWeights.sour = 0.5
    form.tasteWeights.sweet = 0.3
    form.tasteWeights.salty = 0.7
    form.tasteWeights.umami = 0.8
    form.tasteWeights.light = 0.2
    return
  }
  tasteItems.forEach((item) => {
    form.tasteWeights[item.key] = 0.5
  })
}

function recognizeAllergens() {
  const text = String(allergenInput.value || '').trim().toLowerCase()
  if (!text) {
    form.allergens = []
    return
  }
  const detected = new Set()
  Object.entries(allergenKeywordMap).forEach(([key, keywords]) => {
    if (keywords.some((word) => text.includes(word.toLowerCase()))) {
      detected.add(key)
    }
  })
  form.allergens = Array.from(detected)
}

function removeAllergen(allergen) {
  form.allergens = form.allergens.filter((item) => item !== allergen)
}

async function save() {
  saving.value = true
  try {
    await authStore.savePreferences({
      spiceLevel: form.spiceLevel,
      isVegetarian: form.isVegetarian,
      allergens: form.allergens,
      cuisinePreferences: form.cuisinePreferences,
      dislikedIngredients: form.dislikedIngredients,
      preferredCookingMethods: form.preferredCookingMethods,
      toolsAvailable: form.toolsAvailable,
      budgetLevel: form.budgetLevel,
      scenarioPreferences: { ...form.scenarioPreferences },
      tasteWeights: { ...form.tasteWeights }
    })
    setSfxEnabled(sfxEnabled.value)
    ElMessage.success('偏好已更新')
  } catch (_error) {
    ElMessage.error('保存失败')
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.profile { padding: 20px 0; }
.card {
  max-width: 920px;
  margin: 0 auto;
  padding: 24px;
  border-radius: 12px;
  background: rgba(255,255,255,0.72);
}
.desc { color: #606266; margin-bottom: 16px; }
.form-group { margin-bottom: 16px; }
.form-group > label {
  display: block;
  margin-bottom: 8px;
}
.section {
  margin: 20px 0;
  padding: 16px;
  border-radius: 10px;
  background: rgba(255,255,255,0.55);
}
.section h3 {
  margin: 0 0 12px;
  font-size: 16px;
  color: #303133;
}
.grid {
  display: grid;
  gap: 16px;
}
.grid.two {
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  align-items: start;
}
.grid.three {
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
}
.inline {
  display: flex;
  align-items: center;
}
.vegetarian-group {
  margin-top: -4px;
}
.budget-group {
  align-items: flex-start;
}
.budget-group :deep(.el-radio-group) {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.taste-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.preset-actions {
  display: flex;
  gap: 8px;
}
.taste-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
  gap: 12px 20px;
}
.taste-item label {
  display: block;
  margin-bottom: 8px;
  color: #606266;
}
.allergen-actions {
  margin-top: 10px;
  display: flex;
  align-items: center;
  gap: 10px;
}
.allergen-hint {
  color: #909399;
  font-size: 12px;
}
.tag-list {
  margin-top: 12px;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.allergen-empty {
  color: #909399;
  font-size: 12px;
}
.actions { margin-top: 20px; }
</style>
