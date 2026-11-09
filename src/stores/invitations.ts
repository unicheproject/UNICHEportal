import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { listReceivedInvitations, describeError, type InvitationSummaryDto } from '@/api/catalogue'

/**
 * Invitations addressed to the signed-in user. Shared so the header can show the pending count and
 * the Dashboard/Invitations pages stay in sync after an accept.
 */
export const useInvitationsStore = defineStore('invitations', () => {
  const received = ref<InvitationSummaryDto[]>([])
  const loaded = ref(false)
  const error = ref<string | null>(null)

  const pending = computed(() => received.value.filter((i) => i.status === 'PENDING'))

  async function load(): Promise<void> {
    error.value = null
    try {
      received.value = await listReceivedInvitations()
      loaded.value = true
    } catch (e) {
      error.value = describeError(e)
    }
  }

  return { received, pending, loaded, error, load }
})
