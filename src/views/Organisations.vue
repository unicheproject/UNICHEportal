<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { useAuthzStore } from '@/stores/authz'
import {
  listOrganisations,
  listDeletedOrganisations,
  restoreOrganisation,
  fetchOrganisationImage,
  describeError,
  type OrganisationDto,
} from '@/api/catalogue'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { AuthedImage } from '@/components/ui/image'

const authzStore = useAuthzStore()

const orgs = ref<OrganisationDto[]>([])
const loading = ref(true)
const error = ref<string | null>(null)

const isAdmin = computed(() => !!authzStore.context?.platformAdmin)
const showDeleted = ref(false)
const deletedOrgs = ref<OrganisationDto[]>([])
const deletedError = ref<string | null>(null)
const restoringId = ref<string | null>(null)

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

async function toggleDeleted() {
  showDeleted.value = !showDeleted.value
  if (showDeleted.value) {
    deletedError.value = null
    try {
      deletedOrgs.value = await listDeletedOrganisations()
    } catch (e) {
      deletedError.value = describeError(e)
    }
  }
}

async function restore(orgId: string) {
  restoringId.value = orgId
  deletedError.value = null
  try {
    await restoreOrganisation(orgId)
    await Promise.all([
      load(),
      listDeletedOrganisations().then((d) => (deletedOrgs.value = d)),
    ])
  } catch (e) {
    deletedError.value = describeError(e)
  } finally {
    restoringId.value = null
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
      <div class="flex gap-2">
        <Button v-if="isAdmin" variant="outline" @click="toggleDeleted">
          {{ showDeleted ? 'Hide deleted' : 'Show deleted' }}
        </Button>
        <RouterLink v-if="authzStore.can('create')" to="/orgs/new" :class="buttonVariants()">
          New organisation
        </RouterLink>
      </div>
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
            <div class="flex items-center gap-3">
              <AuthedImage
                v-if="org.hasImage"
                :loader="() => fetchOrganisationImage(org.id)"
                :alt="`${org.name} image`"
                class="h-10 w-10 shrink-0 rounded-md border"
              />
              <CardTitle>{{ org.name }}</CardTitle>
            </div>
          </CardHeader>
          <CardContent class="space-y-1 text-sm text-muted-foreground">
            <div>{{ org.slug }}</div>
            <div>Status: {{ org.status }}</div>
          </CardContent>
        </Card>
      </RouterLink>
    </div>

    <!-- Soft-deleted organisations (platform admins only) — restore from here. -->
    <section v-if="isAdmin && showDeleted" class="space-y-3">
      <h2 class="text-lg font-semibold">Deleted organisations</h2>
      <p v-if="deletedError" class="text-sm text-destructive">{{ deletedError }}</p>
      <Card v-if="!deletedOrgs.length">
        <CardContent class="py-8 text-center text-sm text-muted-foreground">
          No deleted organisations.
        </CardContent>
      </Card>
      <Card v-for="org in deletedOrgs" :key="org.id">
        <CardContent class="flex items-center justify-between py-4 text-sm">
          <div>
            <div class="font-medium">{{ org.name }}</div>
            <div class="text-muted-foreground">{{ org.slug }}</div>
          </div>
          <Button
            variant="outline"
            size="sm"
            :disabled="restoringId === org.id"
            @click="restore(org.id)"
          >
            {{ restoringId === org.id ? 'Restoring…' : 'Restore' }}
          </Button>
        </CardContent>
      </Card>
    </section>
  </div>
</template>
