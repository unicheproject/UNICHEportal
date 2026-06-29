<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { useAuthzStore } from '@/stores/authz'
import {
  getProject,
  listProjectInvitations,
  issueInvitation,
  describeError,
  type ProjectDto,
  type InvitationSummaryDto,
  type IssuedInvitationDto,
} from '@/api/catalogue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { formatDate } from '@/lib/format'

const route = useRoute()
const authzStore = useAuthzStore()
const orgId = route.params.orgId as string
const projectId = route.params.projectId as string

const project = ref<ProjectDto | null>(null)
const invitations = ref<InvitationSummaryDto[]>([])
const loading = ref(true)
const error = ref<string | null>(null)

// Only managers of the org (or admins) may invite or see the project's invitations.
const canManage = computed(() => authzStore.can('create', { orgId }))

const email = ref('')
const sending = ref(false)
const inviteError = ref<string | null>(null)
const lastIssued = ref<IssuedInvitationDto | null>(null)
const copied = ref(false)

const acceptLink = computed(() =>
  lastIssued.value ? `${window.location.origin}/invitations/accept?token=${lastIssued.value.token}` : '',
)

const STATUS_CLASS: Record<string, string> = {
  PENDING: 'text-primary',
  ACCEPTED: 'text-muted-foreground',
  EXPIRED: 'text-destructive',
  REVOKED: 'text-destructive',
}

async function loadInvitations() {
  if (!canManage.value) return
  invitations.value = await listProjectInvitations(projectId)
}

async function load() {
  loading.value = true
  error.value = null
  try {
    await authzStore.load()
    project.value = await getProject(projectId)
    await loadInvitations()
  } catch (e) {
    error.value = describeError(e)
  } finally {
    loading.value = false
  }
}

async function invite() {
  sending.value = true
  inviteError.value = null
  copied.value = false
  try {
    lastIssued.value = await issueInvitation(projectId, email.value.trim())
    email.value = ''
    await loadInvitations()
  } catch (e) {
    inviteError.value = describeError(e)
  } finally {
    sending.value = false
  }
}

async function copyLink() {
  try {
    await navigator.clipboard.writeText(acceptLink.value)
    copied.value = true
  } catch {
    // Clipboard may be unavailable (insecure context) — the link is shown for manual copy.
    copied.value = false
  }
}

onMounted(load)
</script>

<template>
  <div class="space-y-6">
    <RouterLink :to="`/orgs/${orgId}`" class="text-sm text-muted-foreground hover:underline">
      ← Organisation
    </RouterLink>

    <p v-if="loading" class="text-sm text-muted-foreground">Loading…</p>
    <p v-else-if="error" class="text-sm text-destructive">{{ error }}</p>

    <template v-else-if="project">
      <div>
        <h1 class="text-2xl font-bold">{{ project.name }}</h1>
        <p class="text-sm text-muted-foreground">
          {{ project.slug }} · {{ project.tool.name }} · {{ project.status }}
        </p>
      </div>

      <!-- Invite form (managers/admins only). -->
      <Card v-if="canManage">
        <CardHeader><CardTitle>Invite a curator</CardTitle></CardHeader>
        <CardContent class="space-y-4">
          <form class="flex items-start gap-2" @submit.prevent="invite">
            <div class="flex-1">
              <Input v-model="email" type="email" placeholder="curator@example.org" />
            </div>
            <Button type="submit" :disabled="sending || !email">
              {{ sending ? 'Sending…' : 'Send invitation' }}
            </Button>
          </form>

          <p v-if="inviteError" class="text-sm text-destructive">{{ inviteError }}</p>

          <!-- No email is sent yet, so surface the link for the manager to deliver manually. -->
          <div v-if="lastIssued" class="space-y-2 rounded-md border bg-secondary/40 p-3 text-sm">
            <p class="font-medium">Invitation created for {{ lastIssued.email }}</p>
            <p class="text-muted-foreground">
              Email delivery isn't wired up yet — share this link with them:
            </p>
            <div class="flex items-center gap-2">
              <code class="flex-1 truncate rounded bg-background px-2 py-1 text-xs">{{ acceptLink }}</code>
              <Button size="sm" variant="outline" type="button" @click="copyLink">
                {{ copied ? 'Copied' : 'Copy' }}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <!-- This project's invitations (managers/admins only). -->
      <section v-if="canManage" class="space-y-3">
        <h2 class="text-lg font-semibold">Invitations</h2>

        <Card v-if="!invitations.length">
          <CardContent class="py-8 text-center text-sm text-muted-foreground">
            No invitations for this project yet.
          </CardContent>
        </Card>

        <Card v-for="invite in invitations" :key="invite.id">
          <CardContent class="flex items-center justify-between py-4 text-sm">
            <div>
              <div class="font-medium">{{ invite.email }}</div>
              <div class="text-muted-foreground">
                {{ invite.role.toLowerCase() }} · expires {{ formatDate(invite.expiresAt) }}
              </div>
            </div>
            <span class="text-xs font-medium" :class="STATUS_CLASS[invite.status]">
              {{ invite.status.toLowerCase() }}
            </span>
          </CardContent>
        </Card>
      </section>
    </template>
  </div>
</template>
