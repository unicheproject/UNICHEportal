<script setup lang="ts">
import { onMounted } from 'vue'
import { storeToRefs } from 'pinia'
import { useAuthStore } from '@/stores/auth'
import { useAuthzStore } from '@/stores/authz'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

const authStore = useAuthStore()
const authzStore = useAuthzStore()
const { profile } = storeToRefs(authStore)
const { context, loading, error } = storeToRefs(authzStore)

onMounted(() => authzStore.load())
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold">Dashboard</h1>
      <p class="text-sm text-muted-foreground">
        Your identity and platform authorization, resolved by the Catalogue.
      </p>
    </div>

    <Card>
      <CardHeader><CardTitle>Profile</CardTitle></CardHeader>
      <CardContent class="space-y-1 text-sm">
        <div><span class="text-muted-foreground">Name:</span> {{ profile?.name ?? '—' }}</div>
        <div><span class="text-muted-foreground">Username:</span> {{ profile?.username ?? '—' }}</div>
        <div><span class="text-muted-foreground">Email:</span> {{ profile?.email ?? '—' }}</div>
        <div class="break-all"><span class="text-muted-foreground">Subject:</span> {{ profile?.subject ?? '—' }}</div>
      </CardContent>
    </Card>

    <Card>
      <CardHeader><CardTitle>Authorization</CardTitle></CardHeader>
      <CardContent class="space-y-3 text-sm">
        <p v-if="loading" class="text-muted-foreground">Loading…</p>
        <p v-else-if="error" class="text-destructive">{{ error }}</p>
        <template v-else-if="context">
          <div>
            <span class="text-muted-foreground">Platform admin:</span>
            <span :class="context.platformAdmin ? 'font-semibold text-primary' : 'text-muted-foreground'">
              {{ context.platformAdmin ? 'yes' : 'no' }}
            </span>
          </div>

          <div>
            <div class="text-muted-foreground">Managed organisations</div>
            <ul v-if="context.managedOrganisations.length" class="ml-4 list-disc">
              <li v-for="orgId in context.managedOrganisations" :key="orgId" class="break-all">{{ orgId }}</li>
            </ul>
            <p v-else class="ml-4 text-muted-foreground">none</p>
          </div>

          <div>
            <div class="text-muted-foreground">Project memberships</div>
            <ul v-if="context.projectMemberships.length" class="ml-4 list-disc">
              <li v-for="m in context.projectMemberships" :key="m.projectId" class="break-all">
                {{ m.projectId }} ({{ m.role }})
              </li>
            </ul>
            <p v-else class="ml-4 text-muted-foreground">none</p>
          </div>
        </template>
      </CardContent>
    </Card>
  </div>
</template>
