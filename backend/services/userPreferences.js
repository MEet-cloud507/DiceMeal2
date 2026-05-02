function parseAllergens(raw) {
  const keywords = {
    花生: ['peanut', 'peanuts', '花生'],
    坚果: ['nuts', 'nut', 'tree nut', '坚果', '核桃', '腰果', '杏仁', '榛子', '开心果'],
    牛奶: ['milk', 'dairy', '牛奶', '乳制品', '奶'],
    鸡蛋: ['egg', 'eggs', '鸡蛋', '蛋类'],
    海鲜: ['seafood', 'shrimp', 'crab', 'fish', 'shellfish', '海鲜', '虾', '蟹', '鱼类', '贝类'],
    大豆: ['soy', 'soybean', 'tofu', '豆制品', '黄豆', '大豆', '豆腐'],
    小麦: ['wheat', 'gluten', '小麦', '麸质', '面粉']
  };

  const values = Array.isArray(raw) ? raw : [raw];
  const normalizedValues = values
    .map((item) => String(item || '').trim())
    .filter(Boolean);

  if (!normalizedValues.length) return [];

  const splitPattern = /[，,、;/|]/g;
  const parts = normalizedValues
    .flatMap((value) => value.split(splitPattern))
    .map((item) => item.trim())
    .filter(Boolean);

  const fullText = normalizedValues.join(' ').toLowerCase();
  const detected = new Set();

  Object.entries(keywords).forEach(([allergen, terms]) => {
    if (terms.some((term) => fullText.includes(term.toLowerCase()))) {
      detected.add(allergen);
    }
  });

  const knownAliases = new Set(
    Object.entries(keywords).flatMap(([key, terms]) => [key.toLowerCase(), ...terms.map((term) => term.toLowerCase())])
  );
  const stopWords = new Set(['过敏', '过敏原', '不能吃', '不吃', '忌口', 'allergy', 'allergic']);
  const custom = [];

  parts.forEach((part) => {
    if (knownAliases.has(part.toLowerCase()) || stopWords.has(part.toLowerCase())) return;
    if (part.length > 20) return;
    if (!custom.includes(part)) custom.push(part);
  });

  return [...detected, ...custom].slice(0, 10);
}

function normalizeTasteWeights(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const toUnit = (v, fallback) => {
    const n = Number(v);
    if (Number.isNaN(n)) return fallback;
    return Math.max(0, Math.min(1, Math.round(n * 100) / 100));
  };
  return {
    spicy: toUnit(source.spicy, 0.5),
    sour: toUnit(source.sour, 0.5),
    sweet: toUnit(source.sweet, 0.5),
    salty: toUnit(source.salty, 0.5),
    umami: toUnit(source.umami, 0.5),
    light: toUnit(source.light, 0.5)
  };
}

function defaultPreferenceProfile() {
  return {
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
    tasteWeights: normalizeTasteWeights({})
  };
}

function normalizeStringList(raw, maxItems = 10) {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => String(item || '').trim())
    .filter(Boolean)
    .slice(0, maxItems);
}

function safeParsePreferenceProfile(raw) {
  try {
    const parsed = raw ? JSON.parse(raw) : null;
    if (Array.isArray(parsed)) {
      return {
        ...defaultPreferenceProfile(),
        allergens: parseAllergens(parsed)
      };
    }
    if (!parsed || typeof parsed !== 'object') {
      return defaultPreferenceProfile();
    }
    return {
      allergens: parseAllergens(parsed.allergens),
      cuisinePreferences: normalizeStringList(parsed.cuisinePreferences, 12),
      dislikedIngredients: normalizeStringList(parsed.dislikedIngredients, 15),
      preferredCookingMethods: normalizeStringList(parsed.preferredCookingMethods, 10),
      toolsAvailable: normalizeStringList(parsed.toolsAvailable, 10),
      budgetLevel: ['low', 'medium', 'high'].includes(parsed.budgetLevel) ? parsed.budgetLevel : 'medium',
      scenarioPreferences: {
        weekdayQuickMeal: Boolean(parsed?.scenarioPreferences?.weekdayQuickMeal),
        weekendExplore: Boolean(parsed?.scenarioPreferences?.weekendExplore),
        fitnessMode: Boolean(parsed?.scenarioPreferences?.fitnessMode)
      },
      tasteWeights: normalizeTasteWeights(parsed.tasteWeights)
    };
  } catch (_error) {
    return defaultPreferenceProfile();
  }
}

module.exports = {
  parseAllergens,
  normalizeTasteWeights,
  normalizeStringList,
  safeParsePreferenceProfile,
  defaultPreferenceProfile
};
