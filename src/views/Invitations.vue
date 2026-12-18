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
import { Inbox, Send } from 'lucide-vue-next'
import { useInvitationsStore } from '@/stores/invitations'
import { Alert } from '@/components/ui/alert'
import { StatusBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { EmptyState, PageHeader } from '@/components/ui/page'
import RowListSkeleton from '@/components/RowListSkeleton.vue'
import { formatDate } from '@/lib/format'

const authzStore = useAuthzStore()
const invitationsStore = useInvitationsStore()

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
    await Promise.all([load(), invitationsStore.load()])
  } catch (e) {
    error.value = describeError(e)
  } finally {
    acceptingId.value = null
  }
}

onMounted(load)
</script>

<template>
  <div class="space-y-10">
    <PageHeader title="Invitations" description="Invitations to join projects and organisations, and the ones you have sent." />

    <RowListSkeleton v-if="loading" />
    <Alert v-else-if="error" variant="error" title="Invitations could not be loaded">
      {{ error }}
      <template #action>
        <Button variant="ghost" size="sm" @click="load">Try again</Button>
      </template>
    </Alert>

    <template v-else>
      <section aria-labelledby="received-title" class="space-y-3">
        <h2 id="received-title" class="section-title">Sent to you</h2>
        <EmptyState
          v-if="!received.length"
          :icon="Inbox"
          title="No invitations for you"
          text="When someone invites you to a project or an organisation, the invitation appears here and on your dashboard."
        />
        <ul v-else class="panel divide-y overflow-hidden">
          <li
            v-for="invite in received"
            :key="invite.id"
            class="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-4 sm:px-5"
          >
            <div class="min-w-0 flex-1">
              <p class="truncate text-sm font-bold text-foreground">{{ invite.projectName ?? invite.orgName }}</p>
              <p class="mt-0.5 text-xs text-muted-foreground">
                <template v-if="invite.projectName">{{ invite.orgName }} · </template>As {{ invite.role.toLowerCase() }} · Expires {{ formatDate(invite.expiresAt) }}
              </p>
            </div>
            <Button
              v-if="invite.status === 'PENDING'"
              size="sm"
              :disabled="acceptingId === invite.id"
              @click="accept(invite)"
            >
              {{ acceptingId === invite.id ? 'Accepting…' : 'Accept' }}
            </Button>
            <StatusBadge v-else :status="invite.status" />
          </li>
        </ul>
      </section>

      <section aria-labelledby="issued-title" class="space-y-3">
        <h2 id="issued-title" class="section-title">Sent by you</h2>
        <EmptyState
          v-if="!issued.length"
          :icon="Send"
          title="You haven't invited anyone"
          text="Curators are invited from a project's Invitations tab; managers and members from an organisation's Members tab."
        />
        <ul v-else class="panel divide-y overflow-hidden">
          <li v-for="invite in issued" :key="invite.id" class="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5 sm:px-5">
            <div class="min-w-0 flex-1">
              <p class="truncate text-sm font-bold text-foreground">{{ invite.email }}</p>
              <p class="mt-0.5 text-xs text-muted-foreground">
                <template v-if="invite.projectName">{{ invite.projectName }} · </template>{{ invite.orgName }} · As {{ invite.role.toLowerCase() }} · Expires {{ formatDate(invite.expiresAt) }}
              </p>
            </div>
            <StatusBadge :status="invite.status" />
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>
