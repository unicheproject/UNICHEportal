import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import { useAuthStore } from './stores/auth'
import './assets/globals.css'

const app = createApp(App)
app.use(createPinia())

// Attempt silent SSO before the router (and its guard) come online, so the first
// navigation already knows whether a session exists.
const authStore = useAuthStore()
authStore.bootstrap().finally(() => {
  app.use(router)
  app.mount('#app')
})
