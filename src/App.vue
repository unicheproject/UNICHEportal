<script setup lang="ts">
import { RouterLink, RouterView } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { Button } from '@/components/ui/button'

const authStore = useAuthStore()
</script>

<template>
  <div class="min-h-screen bg-background">
    <header class="border-b">
      <div class="container flex h-16 items-center justify-between">
        <div class="flex items-center gap-6">
          <span class="text-lg font-semibold">UNICHE Platform Portal</span>
          <nav v-if="authStore.authenticated" class="flex items-center gap-4 text-sm">
            <RouterLink
              to="/"
              class="text-muted-foreground hover:text-foreground"
              exact-active-class="text-foreground font-medium"
            >
              Dashboard
            </RouterLink>
            <RouterLink
              to="/orgs"
              class="text-muted-foreground hover:text-foreground"
              active-class="text-foreground font-medium"
            >
              Organisations
            </RouterLink>
          </nav>
        </div>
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
