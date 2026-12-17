<script setup lang="ts">
import { onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { Button } from '@/components/ui/button'

const authStore = useAuthStore()
const router = useRouter()

onMounted(() => {
  // If a silent-SSO session already exists, skip the login screen.
  if (authStore.authenticated) {
    router.replace('/')
  }
})
</script>

<template>
  <div class="mx-auto max-w-[400px] pt-6 md:pt-16">
    <h1 class="text-[28px] font-bold leading-tight tracking-[-0.01em]">Sign in to UNICHE</h1>
    <p class="mt-2 text-sm text-body">
      Use your UNICHE account to reach your organisations, projects and authoring tools.
    </p>
    <Button variant="primary" size="lg" class="mt-8 w-full" @click="authStore.login('/')">Continue to sign in</Button>
    <p class="mt-10 text-xs text-muted-foreground">
      Unified No-Code platform for Interactive Cultural Heritage Experiences
    </p>
  </div>
</template>
