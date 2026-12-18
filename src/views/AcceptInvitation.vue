<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { storeToRefs } from 'pinia'
import { useAuthStore } from '@/stores/auth'
import { useAuthzStore } from '@/stores/authz'
import {
  lookupInvitation,
  acceptInvitation,
  describeError,
  type InvitationLookupDto,
  type AcceptInvitationResultDto,
} from '@/api/catalogue'
import { CircleCheck, MailX } from 'lucide-vue-next'
import { useInvitationsStore } from '@/stores/invitations'
import { Alert } from '@/components/ui/alert'
import { Button, buttonVariants } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/page'

const route = useRoute()
const authStore = useAuthStore()
const authzStore = useAuthzStore()
const invitationsStore = useInvitationsStore()
const { profile } = storeToRefs(authStore)

const token = computed(() => {
  const t = route.query.token
  if (typeof t === 'string') return t
  if (Array.isArray(t) && typeof t[0] === 'string') return t[0]
  return ''
})

const invite = ref<InvitationLookupDto | null>(null)
const loading = ref(true)
const error = ref<string | null>(null)

const accepting = ref(false)
const accepted = ref<AcceptInvitationResultDto | null>(null)

// The accepting user's email must match the invited address (the Catalogue enforces this too).
const emailMismatch = computed(
  () =>
    invite.value != null &&
    profile.value?.email != null &&
    profile.value.email.toLowerCase() !== invite.value.email.toLowerCase(),
)

onMounted(async () => {
  if (!token.value) {
    loading.value = false
    error.value = 'This link is missing its invitation token.'
    return
  }
  try {
    invite.value = await lookupInvitation(token.value)
  } catch (e) {
    error.value = describeError(e)
  } finally {
    loading.value = false
  }
})

async function accept() {
  accepting.value = true
  error.value = null
  try {
    accepted.value = await acceptInvitation(token.value)
    // The grant changes this user's authorization, so refresh the cached context platform-wide.
    await authzStore.refresh()
    invitationsStore.load()
  } catch (e) {
    error.value = describeError(e)
  } finally {
    accepting.value = false
  }
}
</script>

<template>
  <div class="mx-auto max-w-[448px] pt-4 md:pt-10">
    <div v-if="loading" class="space-y-4" aria-busy="true">
      <Skeleton class="h-4 w-32" />
      <Skeleton class="h-8 w-3/4" />
      <Skeleton class="h-28 w-full" />
    </div>

    <!-- Accepted: confirmation. -->
    <div v-else-if="accepted" class="space-y-6">
      <span class="flex h-12 w-12 items-center justify-center bg-success/10 text-success" aria-hidden="true">
        <CircleCheck class="h-6 w-6" />
      </span>
      <div>
        <h1 class="text-[28px] font-bold leading-tight tracking-[-0.01em]">
          You've joined {{ accepted.projectName ?? accepted.orgName ?? invite?.orgName }}
        </h1>
        <p class="mt-2 text-sm text-body">
          <template v-if="accepted.projectId">
            You are now a {{ accepted.role.toLowerCase() }} on this project. It's listed on your dashboard from now on.
          </template>
          <template v-else>You are now a {{ accepted.role.toLowerCase() }} of this organisation.</template>
        </p>
      </div>
      <div class="flex flex-col gap-2 sm:flex-row">
        <RouterLink
          v-if="accepted.projectId"
          :to="`/orgs/${accepted.orgId}/projects/${accepted.projectId}`"
          :class="buttonVariants({ variant: 'primary' })"
        >
          Open project
        </RouterLink>
        <RouterLink v-else :to="`/orgs/${accepted.orgId}`" :class="buttonVariants({ variant: 'primary' })">
          Open organisation
        </RouterLink>
        <RouterLink to="/" :class="buttonVariants({ variant: 'ghost' })">Go to dashboard</RouterLink>
      </div>
    </div>

    <!-- Lookup failed (bad/unknown token, etc.). -->
    <div v-else-if="error && !invite" class="space-y-6">
      <span class="flex h-12 w-12 items-center justify-center bg-muted text-muted-foreground" aria-hidden="true">
        <MailX class="h-6 w-6" />
      </span>
      <div>
        <h1 class="text-[28px] font-bold leading-tight tracking-[-0.01em]">This invitation link doesn't work</h1>
        <p class="mt-2 text-sm text-body">
          The link may be incomplete, or the invitation was replaced by a newer one. Ask the person who
          invited you to send a new link.
        </p>
        <p class="mt-2 text-xs text-muted-foreground">{{ error }}</p>
      </div>
      <RouterLink to="/" :class="buttonVariants({ variant: 'outline' })">Go to dashboard</RouterLink>
    </div>

    <!-- Preview + accept. -->
    <div v-else-if="invite" class="space-y-6">
      <div>
        <p class="text-sm text-muted-foreground">You're invited to join</p>
        <h1 class="mt-1 text-[28px] font-bold leading-tight tracking-[-0.01em]">{{ invite.projectName ?? invite.orgName }}</h1>
      </div>

      <dl class="panel divide-y text-sm">
        <div v-if="invite.projectName" class="flex justify-between gap-4 px-5 py-3">
          <dt class="text-muted-foreground">Organisation</dt>
          <dd class="text-right font-semibold text-foreground">{{ invite.orgName }}</dd>
        </div>
        <div class="flex justify-between gap-4 px-5 py-3">
          <dt class="text-muted-foreground">Your role</dt>
          <dd class="text-right font-semibold text-foreground">{{ invite.role.charAt(0) + invite.role.slice(1).toLowerCase() }}</dd>
        </div>
        <div class="flex justify-between gap-4 px-5 py-3">
          <dt class="text-muted-foreground">Sent to</dt>
          <dd class="min-w-0 truncate text-right font-semibold text-foreground">{{ invite.email }}</dd>
        </div>
      </dl>

      <Alert v-if="invite.status === 'ACCEPTED'" variant="info" title="Already accepted">
        This invitation has been used. It is on your dashboard if it was accepted with your account.
      </Alert>
      <Alert v-else-if="invite.status === 'EXPIRED'" variant="warning" title="This invitation has expired">
        Ask the person who invited you to send a new one.
      </Alert>
      <Alert v-else-if="invite.status === 'REVOKED'" variant="error" title="This invitation was withdrawn">
        Contact the organisation's manager if you think this is a mistake.
      </Alert>

      <template v-else>
        <Alert v-if="emailMismatch" variant="warning" title="Wrong account">
          You're signed in as <strong>{{ profile?.email }}</strong>, but this invitation was sent to
          <strong>{{ invite.email }}</strong>. Sign out and sign in with the invited address to accept.
        </Alert>

        <Alert v-if="error" variant="error">{{ error }}</Alert>

        <div class="flex flex-col gap-2 sm:flex-row">
          <Button v-if="!emailMismatch" variant="primary" size="lg" :disabled="accepting" @click="accept">
            {{ accepting ? 'Accepting…' : 'Accept invitation' }}
          </Button>
          <Button v-else variant="outline" @click="authStore.logout()">Sign out</Button>
        </div>
      </template>
    </div>
  </div>
</template>
