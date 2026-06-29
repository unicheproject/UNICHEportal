<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { useAuthzStore } from '@/stores/authz'
import {
  getOrganisation,
  listProjects,
  listOrgManagers,
  assignOrgManager,
  removeOrgManager,
  describeError,
  type OrganisationDto,
  type ProjectDto,
  type OrgManagerDto,
} from '@/api/catalogue'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

const route = useRoute()
const authzStore = useAuthzStore()
const orgId = route.params.orgId as string

const org = ref<OrganisationDto | null>(null)
const projects = ref<ProjectDto[]>([])
const loading = ref(true)
const error = ref<string | null>(null)

// Managers of this org may be administered by a manager of it (or any admin).
const canManage = computed(() => authzStore.can('create', { orgId }))

const managers = ref<OrgManagerDto[]>([])
const managerEmail = ref('')
const assigning = ref(false)
const managerError = ref<string | null>(null)
const removingId = ref<string | null>(null)

async function loadManagers() {
  if (!canManage.value) return
  managers.value = await listOrgManagers(orgId)
}

async function load() {
  loading.value = true
  error.value = null
  try {
    await authzStore.load()
    // These reads are independent — fetch concurrently.
    const [o, p] = await Promise.all([getOrganisation(orgId), listProjects(orgId)])
    org.value = o
    projects.value = p
    await loadManagers()
  } catch (e) {
    error.value = describeError(e)
  } finally {
    loading.value = false
  }
}

async function assignManager() {
  assigning.value = true
  managerError.value = null
  try {
    await assignOrgManager(orgId, managerEmail.value.trim())
    managerEmail.value = ''
    await loadManagers()
  } catch (e) {
    managerError.value = describeError(e)
  } finally {
    assigning.value = false
  }
}

async function removeManager(userId: string) {
  removingId.value = userId
  managerError.value = null
  try {
    await removeOrgManager(orgId, userId)
    await loadManagers()
  } catch (e) {
    managerError.value = describeError(e)
  } finally {
    removingId.value = null
  }
}

onMounted(load)
</script>

<template>
  <div class="space-y-6">
    <RouterLink to="/orgs" class="text-sm text-muted-foreground hover:underline">
      ← Organisations
    </RouterLink>

    <p v-if="loading" class="text-sm text-muted-foreground">Loading…</p>
    <p v-else-if="error" class="text-sm text-destructive">{{ error }}</p>

    <template v-else-if="org">
      <div class="flex items-start justify-between">
        <div>
          <h1 class="text-2xl font-bold">{{ org.name }}</h1>
          <p class="text-sm text-muted-foreground">{{ org.slug }} · {{ org.status }}</p>
        </div>
        <RouterLink
          v-if="authzStore.can('create', { orgId })"
          :to="`/orgs/${orgId}/projects/new`"
          :class="buttonVariants()"
        >
          New project
        </RouterLink>
      </div>

      <section class="space-y-3">
        <h2 class="text-lg font-semibold">Projects</h2>

        <Card v-if="!projects.length">
          <CardContent class="py-8 text-center text-sm text-muted-foreground">
            No projects in this organisation yet.
          </CardContent>
        </Card>

        <div v-else class="grid gap-4 sm:grid-cols-2">
          <RouterLink
            v-for="project in projects"
            :key="project.id"
            :to="`/orgs/${orgId}/projects/${project.id}`"
            class="block"
          >
            <Card class="h-full hover:border-primary">
              <CardHeader>
                <CardTitle>{{ project.name }}</CardTitle>
              </CardHeader>
              <CardContent class="space-y-1 text-sm text-muted-foreground">
                <div>{{ project.slug }}</div>
                <div>
                  Tool:
                  <span class="font-medium text-foreground">{{ project.tool.name }}</span>
                </div>
                <div>Status: {{ project.status }}</div>
              </CardContent>
            </Card>
          </RouterLink>
        </div>
      </section>

      <!-- Organisation managers (managers of this org, and admins, only). -->
      <section v-if="canManage" class="space-y-3">
        <h2 class="text-lg font-semibold">Managers</h2>

        <Card>
          <CardContent class="space-y-4 pt-6">
            <form class="flex items-start gap-2" @submit.prevent="assignManager">
              <div class="flex-1">
                <Input v-model="managerEmail" type="email" placeholder="person@example.org" />
              </div>
              <Button type="submit" :disabled="assigning || !managerEmail">
                {{ assigning ? 'Adding…' : 'Add manager' }}
              </Button>
            </form>
            <p class="text-xs text-muted-foreground">
              The person must have signed in to the platform at least once.
            </p>
            <p v-if="managerError" class="text-sm text-destructive">{{ managerError }}</p>
          </CardContent>
        </Card>

        <Card v-for="m in managers" :key="m.userId">
          <CardContent class="flex items-center justify-between py-4 text-sm">
            <div>
              <div class="font-medium">{{ m.displayName ?? m.email ?? m.userId }}</div>
              <div class="text-muted-foreground">{{ m.email }}</div>
            </div>
            <Button
              variant="outline"
              size="sm"
              :disabled="removingId === m.userId"
              @click="removeManager(m.userId)"
            >
              {{ removingId === m.userId ? 'Removing…' : 'Remove' }}
            </Button>
          </CardContent>
        </Card>
      </section>
    </template>
  </div>
</template>
