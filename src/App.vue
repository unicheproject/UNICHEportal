<script setup lang="ts">
import { RouterView } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { Button } from '@/components/ui/button'

const authStore = useAuthStore()
</script>

<template>
  <div class="min-h-screen bg-background">
    <header class="border-b">
      <div class="container flex h-16 items-center justify-between">
        <span class="text-lg font-semibold">UNICHE Platform Portal</span>
        <Button v-if="authStore.authenticated" variant="outline" size="sm" @click="authStore.logout()">
          Sign out
        </Button>
      </div>
    </header>
    <main class="container py-8">
      <RouterView />
    </main>
  </div>
</template>
