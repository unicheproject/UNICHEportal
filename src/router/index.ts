import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import Dashboard from '@/views/Dashboard.vue'
import Login from '@/views/Login.vue'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/login', name: 'login', component: Login, meta: { public: true } },
    { path: '/', name: 'dashboard', component: Dashboard },
  ],
})

// Guard: silent SSO is attempted once at startup (main.ts). If there is still no session,
// non-public routes bounce the user to the IdP login.
router.beforeEach((to) => {
  const authStore = useAuthStore()
  if (to.meta.public) {
    return true
  }
  if (!authStore.authenticated) {
    authStore.login(to.fullPath)
    return false
  }
  return true
})

export default router
