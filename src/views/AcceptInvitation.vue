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
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

const route = useRoute()
const authStore = useAuthStore()
const authzStore = useAuthzStore()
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
  } catch (e) {
    error.value = describeError(e)
  } finally {
    accepting.value = false
  }
}
</script>

<template>
  <div class="mx-auto max-w-lg space-y-6">
    <h1 class="text-2xl font-bold">Project invitation</h1>

    <p v-if="loading" class="text-sm text-muted-foreground">Loading invitation…</p>

    <!-- Accepted: confirmation. -->
    <Card v-else-if="accepted">
      <CardHeader><CardTitle>You're in 🎉</CardTitle></CardHeader>
      <CardContent class="space-y-4 text-sm">
        <p>
          You are now a <span class="font-medium">{{ accepted.role.toLowerCase() }}</span> on
          <span class="font-medium">{{ accepted.projectName }}</span>.
        </p>
        <div class="flex gap-2">
          <RouterLink :to="`/orgs/${accepted.orgId}`" :class="buttonVariants()">
            Go to organisation
          </RouterLink>
          <RouterLink to="/" :class="buttonVariants({ variant: 'outline' })">Dashboard</RouterLink>
        </div>
      </CardContent>
    </Card>

    <!-- Lookup failed (bad/unknown token, etc.). -->
    <Card v-else-if="error && !invite">
      <CardContent class="space-y-2 py-8 text-center">
        <p class="text-sm text-destructive">{{ error }}</p>
        <RouterLink to="/" class="text-sm text-muted-foreground hover:underline">
          Back to dashboard
        </RouterLink>
      </CardContent>
    </Card>

    <!-- Preview + accept. -->
    <Card v-else-if="invite">
      <CardHeader><CardTitle>{{ invite.projectName }}</CardTitle></CardHeader>
      <CardContent class="space-y-4 text-sm">
        <div class="space-y-1 text-muted-foreground">
          <div>Organisation: <span class="text-foreground">{{ invite.orgName }}</span></div>
          <div>Role: <span class="text-foreground">{{ invite.role.toLowerCase() }}</span></div>
          <div>Invited address: <span class="text-foreground">{{ invite.email }}</span></div>
        </div>

        <p v-if="invite.status === 'ACCEPTED'" class="text-muted-foreground">
          This invitation has already been accepted.
        </p>
        <p v-else-if="invite.status === 'EXPIRED'" class="text-destructive">
          This invitation has expired.
        </p>
        <p v-else-if="invite.status === 'REVOKED'" class="text-destructive">
          This invitation has been revoked.
        </p>

        <template v-else>
          <p v-if="emailMismatch" class="text-destructive">
            You are signed in as <span class="font-medium">{{ profile?.email }}</span>, but this
            invitation was sent to <span class="font-medium">{{ invite.email }}</span>. Sign in with
            the invited account to accept.
          </p>

          <p v-if="error" class="text-sm text-destructive">{{ error }}</p>

          <Button :disabled="accepting || emailMismatch" @click="accept">
            {{ accepting ? 'Accepting…' : 'Accept invitation' }}
          </Button>
        </template>
      </CardContent>
    </Card>
  </div>
</template>
