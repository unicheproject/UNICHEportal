<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { useAuthzStore } from '@/stores/authz'
import {
  getOrganisation,
  listProjects,
  describeError,
  type OrganisationDto,
  type ProjectDto,
} from '@/api/catalogue'
import { buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

const route = useRoute()
const authzStore = useAuthzStore()
const orgId = route.params.orgId as string

const org = ref<OrganisationDto | null>(null)
const projects = ref<ProjectDto[]>([])
const loading = ref(true)
const error = ref<string | null>(null)

async function load() {
  loading.value = true
  error.value = null
  try {
    // The two reads are independent — fetch concurrently.
    const [o, p] = await Promise.all([getOrganisation(orgId), listProjects(orgId)])
    org.value = o
    projects.value = p
  } catch (e) {
    error.value = describeError(e)
  } finally {
    loading.value = false
  }
}

onMounted(async () => {
  await authzStore.load()
  await load()
})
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
    </template>
  </div>
</template>
