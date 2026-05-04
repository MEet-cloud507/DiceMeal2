import { createRouter, createWebHistory } from 'vue-router'
import Home from '../views/Home.vue'
import RecipeList from '../views/RecipeList.vue'
import RecipeDetail from '../views/RecipeDetail.vue'
import Favorites from '../views/Favorites.vue'
import History from '../views/History.vue'
import Profile from '../views/Profile.vue'
import CookMode from '../views/CookMode.vue'
import Tips from '../views/Tips.vue'
import PairHome from '../views/PairHome.vue'
import PairBind from '../views/PairBind.vue'
import PairSelect from '../views/PairSelect.vue'
import PairSession from '../views/PairSession.vue'
import PairFinish from '../views/PairFinish.vue'
import PairSpace from '../views/PairSpace.vue'
import PairIntimacyMoments from '../views/PairIntimacyMoments.vue'
import CardCouponWallet from '../views/CardCouponWallet.vue'
import PairTakeoutMatch from '../views/PairTakeoutMatch.vue'
import Login from '../components/Auth/Login.vue'
import Register from '../components/Auth/Register.vue'

const routes = [
  {
    path: '/',
    name: 'Home',
    component: Home
  },
  {
    path: '/recipes',
    name: 'RecipeList',
    component: RecipeList
  },
  {
    path: '/pair/recipes',
    name: 'PairRecipeList',
    component: RecipeList,
    meta: { pairRecipePick: true, pairFlowLocked: true }
  },
  {
    path: '/recipes/:id',
    name: 'RecipeDetail',
    component: RecipeDetail
  },
  {
    path: '/favorites',
    name: 'Favorites',
    component: Favorites
  },
  {
    path: '/history',
    name: 'History',
    component: History
  },
  {
    path: '/profile',
    name: 'Profile',
    component: Profile
  },
  {
    path: '/cook-mode',
    name: 'CookMode',
    component: CookMode
  },
  {
    path: '/tips',
    name: 'Tips',
    component: Tips
  },
  {
    path: '/login',
    name: 'Login',
    component: Login
  },
  {
    path: '/register',
    name: 'Register',
    component: Register
  },
  {
    path: '/pair',
    name: 'PairHome',
    component: PairHome
  },
  {
    path: '/pair/bind',
    name: 'PairBind',
    component: PairBind
  },
  {
    path: '/pair/select',
    name: 'PairSelect',
    component: PairSelect,
    meta: { pairFlowLocked: true }
  },
  {
    path: '/pair/role',
    redirect: { path: '/pair/select' }
  },
  {
    path: '/pair/session',
    name: 'PairSession',
    component: PairSession,
    meta: { pairFlowLocked: true }
  },
  {
    path: '/pair/finish',
    name: 'PairFinish',
    component: PairFinish,
    meta: { pairFlowLocked: true }
  },
  {
    path: '/pair/space',
    name: 'PairSpace',
    component: PairSpace
  },
  {
    path: '/pair/intimacy',
    name: 'PairIntimacyMoments',
    component: PairIntimacyMoments
  },
  {
    path: '/pair/wallet',
    name: 'CardCouponWallet',
    component: CardCouponWallet
  },
  {
    path: '/pair/takeout-match',
    name: 'PairTakeoutMatch',
    component: PairTakeoutMatch
  }
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior() {
    // 始终滚动到顶部
    return { top: 0 }
  }
})

/** 允许下一次离开「双人流程锁定」路由（用于确认退出后回首页等） */
let allowPairNavEscape = false
export function setPairNavUnlockOnce() {
  allowPairNavEscape = true
}

router.beforeEach((to, from) => {
  if (allowPairNavEscape) {
    allowPairNavEscape = false
    return true
  }
  const fromLocked = from.matched.some((r) => r.meta.pairFlowLocked)
  const toLocked = to.matched.some((r) => r.meta.pairFlowLocked)
  if (fromLocked && !toLocked) {
    const fromFinish = from.matched.some((r) => r.name === 'PairFinish')
    if (fromFinish && (to.name === 'PairSpace' || to.name === 'PairIntimacyMoments')) {
      return true
    }
    if (to.name === 'CardCouponWallet' || to.name === 'PairTakeoutMatch') {
      return true
    }
    return false
  }
  return true
})

export default router
