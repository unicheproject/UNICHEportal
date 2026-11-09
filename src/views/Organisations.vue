<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Building2, Plus } from 'lucide-vue-next'
import { useAuthzStore } from '@/stores/authz'
import {
  listOrganisations,
  listDeletedOrganisations,
  restoreOrganisation,
  describeError,
  type OrganisationDto,
} from '@/api/catalogue'
import { Alert } from '@/components/ui/alert'
import { StatusBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { EmptyState, PageHeader } from '@/components/ui/page'
import OrgRow from '@/components/OrgRow.vue'
import RowListSkeleton from '@/components/RowListSkeleton.vue'
import CreateOrganisationDialog from '@/components/CreateOrganisationDialog.vue'
import { useCreateQuery } from '@/lib/useCreateQuery'

const authzStore = useAuthzStore()

const orgs = ref<OrganisationDto[]>([])
const loading = ref(true)
const error = ref<string | null>(null)

const isAdmin = computed(() => !!authzStore.context?.platformAdmin)
const showDeleted = ref(false)
const deletedOrgs = ref<OrganisationDto[]>([])
const deletedError = ref<string | null>(null)
const restoringId = ref<string | null>(null)
const creating = useCreateQuery()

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
  <div class="space-y-8">
    <PageHeader title="Organisations" description="Institutions you manage or have projects in.">
      <template #actions>
        <Button v-if="isAdmin" variant="ghost" size="sm" :aria-pressed="showDeleted" @click="toggleDeleted">
          {{ showDeleted ? 'Hide deleted' : 'Show deleted' }}
        </Button>
        <Button v-if="authzStore.can('create')" variant="primary" @click="creating = true">
          <Plus aria-hidden="true" /> New organisation
        </Button>
      </template>
    </PageHeader>

    <RowListSkeleton v-if="loading" />
    <Alert v-else-if="error" variant="error" title="Organisations could not be loaded">
      {{ error }}
      <template #action>
        <Button variant="ghost" size="sm" @click="load">Try again</Button>
      </template>
    </Alert>

    <EmptyState
      v-else-if="!orgs.length"
      :icon="Building2"
      title="No organisations yet"
      :text="
        authzStore.can('create')
          ? 'Organisations hold an institution\'s projects and managers. Create the first one to start.'
          : 'You will see an organisation here once you manage it or are invited to one of its projects.'
      "
    />

    <ul v-else class="panel divide-y overflow-hidden">
      <OrgRow v-for="org in orgs" :key="org.id" :org="org">
        <StatusBadge :status="org.status" class="hidden sm:inline-flex" />
      </OrgRow>
    </ul>

    <!-- Soft-deleted organisations (platform admins only): restore from here. -->
    <section v-if="isAdmin && showDeleted" aria-labelledby="deleted-title" class="space-y-3">
      <h2 id="deleted-title" class="section-title">Deleted organisations</h2>
      <Alert v-if="deletedError" variant="error">{{ deletedError }}</Alert>
      <p v-if="!deletedOrgs.length" class="panel px-5 py-4 text-[13px] text-muted-foreground">
        No deleted organisations.
      </p>
      <ul v-else class="panel divide-y overflow-hidden">
        <li v-for="org in deletedOrgs" :key="org.id" class="flex items-center gap-4 px-4 py-3.5 sm:px-5">
          <div class="min-w-0 flex-1">
            <p class="truncate text-sm font-bold text-muted-foreground line-through decoration-1">{{ org.name }}</p>
            <p class="truncate text-xs text-muted-foreground">{{ org.slug }}</p>
          </div>
          <Button variant="outline" size="sm" :disabled="restoringId === org.id" @click="restore(org.id)">
            {{ restoringId === org.id ? 'Restoring…' : 'Restore' }}
          </Button>
        </li>
      </ul>
    </section>
  
    <CreateOrganisationDialog v-if="authzStore.can('create')" v-model:open="creating" />
  </div>
</template>
