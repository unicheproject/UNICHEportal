<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { useAuthzStore } from '@/stores/authz'
import { listOrganisations, describeError, type OrganisationDto } from '@/api/catalogue'
import { buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

const authzStore = useAuthzStore()

const orgs = ref<OrganisationDto[]>([])
const loading = ref(true)
const error = ref<string | null>(null)

async function load() {
  loading.value = true
  error.value = null
  try {
    orgs.value = await listOrganisations()
  } catch (e) {
    error.value = describeError(e)
  } finally {
    loading.value = false
  }
}

onMounted(async () => {
  // Org creation is platform-admin-only; loading the context lets us gate the button.
  await authzStore.load()
  await load()
})
</script>

<template>
  <div class="space-y-6">
    <div class="flex items-start justify-between">
      <div>
        <h1 class="text-2xl font-bold">Organisations</h1>
        <p class="text-sm text-muted-foreground">Organisations you can manage or reach.</p>
      </div>
      <RouterLink v-if="authzStore.can('create')" to="/orgs/new" :class="buttonVariants()">
        New organisation
      </RouterLink>
    </div>

    <p v-if="loading" class="text-sm text-muted-foreground">Loading…</p>
    <p v-else-if="error" class="text-sm text-destructive">{{ error }}</p>

    <Card v-else-if="!orgs.length">
      <CardContent class="py-8 text-center text-sm text-muted-foreground">
        No organisations visible to you yet.
        <template v-if="authzStore.can('create')">
          Create the first one to get started.
        </template>
      </CardContent>
    </Card>

    <div v-else class="grid gap-4 sm:grid-cols-2">
      <RouterLink
        v-for="org in orgs"
        :key="org.id"
        :to="`/orgs/${org.id}`"
        class="block transition-colors"
      >
        <Card class="h-full hover:border-primary">
          <CardHeader>
            <CardTitle>{{ org.name }}</CardTitle>
          </CardHeader>
          <CardContent class="space-y-1 text-sm text-muted-foreground">
            <div>{{ org.slug }}</div>
            <div>Status: {{ org.status }}</div>
          </CardContent>
        </Card>
      </RouterLink>
    </div>
  </div>
</template>
