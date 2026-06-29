<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useAuthzStore } from '@/stores/authz'
import {
  listReceivedInvitations,
  listIssuedInvitations,
  acceptInvitationById,
  describeError,
  type InvitationSummaryDto,
} from '@/api/catalogue'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { formatDate } from '@/lib/format'

const authzStore = useAuthzStore()

const received = ref<InvitationSummaryDto[]>([])
const issued = ref<InvitationSummaryDto[]>([])
const loading = ref(true)
const error = ref<string | null>(null)
const acceptingId = ref<string | null>(null)

async function load() {
  loading.value = true
  error.value = null
  try {
    // Both lists are independent — fetch concurrently.
    const [r, i] = await Promise.all([listReceivedInvitations(), listIssuedInvitations()])
    received.value = r
    issued.value = i
  } catch (e) {
    error.value = describeError(e)
  } finally {
    loading.value = false
  }
}

async function accept(invite: InvitationSummaryDto) {
  acceptingId.value = invite.id
  error.value = null
  try {
    await acceptInvitationById(invite.id)
    // The grant changes the caller's authorization — refresh the cached context platform-wide.
    await authzStore.refresh()
    await load()
  } catch (e) {
    error.value = describeError(e)
  } finally {
    acceptingId.value = null
  }
}

const STATUS_CLASS: Record<string, string> = {
  PENDING: 'text-primary',
  ACCEPTED: 'text-muted-foreground',
  EXPIRED: 'text-destructive',
  REVOKED: 'text-destructive',
}

onMounted(load)
</script>

<template>
  <div class="space-y-8">
    <div>
      <h1 class="text-2xl font-bold">Invitations</h1>
      <p class="text-sm text-muted-foreground">Invitations sent to you, and ones you've issued.</p>
    </div>

    <p v-if="loading" class="text-sm text-muted-foreground">Loading…</p>
    <p v-else-if="error" class="text-sm text-destructive">{{ error }}</p>

    <template v-else>
      <section class="space-y-3">
        <h2 class="text-lg font-semibold">Sent to you</h2>

        <Card v-if="!received.length">
          <CardContent class="py-8 text-center text-sm text-muted-foreground">
            You have no invitations.
          </CardContent>
        </Card>

        <Card v-for="invite in received" :key="invite.id">
          <CardHeader class="flex flex-row items-start justify-between gap-4 space-y-0">
            <div>
              <CardTitle>{{ invite.projectName }}</CardTitle>
              <p class="text-sm text-muted-foreground">
                {{ invite.orgName }} · {{ invite.role.toLowerCase() }}
              </p>
            </div>
            <span class="text-xs font-medium" :class="STATUS_CLASS[invite.status]">
              {{ invite.status.toLowerCase() }}
            </span>
          </CardHeader>
          <CardContent class="flex items-center justify-between text-sm text-muted-foreground">
            <span>Expires {{ formatDate(invite.expiresAt) }}</span>
            <Button
              v-if="invite.status === 'PENDING'"
              size="sm"
              :disabled="acceptingId === invite.id"
              @click="accept(invite)"
            >
              {{ acceptingId === invite.id ? 'Accepting…' : 'Accept' }}
            </Button>
          </CardContent>
        </Card>
      </section>

      <section class="space-y-3">
        <h2 class="text-lg font-semibold">Issued by you</h2>

        <Card v-if="!issued.length">
          <CardContent class="py-8 text-center text-sm text-muted-foreground">
            You haven't issued any invitations.
          </CardContent>
        </Card>

        <Card v-for="invite in issued" :key="invite.id">
          <CardHeader class="flex flex-row items-start justify-between gap-4 space-y-0">
            <div>
              <CardTitle class="text-base">{{ invite.email }}</CardTitle>
              <p class="text-sm text-muted-foreground">
                {{ invite.projectName }} · {{ invite.orgName }} · {{ invite.role.toLowerCase() }}
              </p>
            </div>
            <span class="text-xs font-medium" :class="STATUS_CLASS[invite.status]">
              {{ invite.status.toLowerCase() }}
            </span>
          </CardHeader>
          <CardContent class="text-sm text-muted-foreground">
            Expires {{ formatDate(invite.expiresAt) }}
          </CardContent>
        </Card>
      </section>
    </template>
  </div>
</template>
