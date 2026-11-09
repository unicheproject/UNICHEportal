<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useAuthzStore } from '@/stores/authz'
import {
  getOrganisation,
  listProjects,
  listOrgManagers,
  assignOrgManager,
  removeOrgManager,
  updateOrganisation,
  deleteOrganisation,
  uploadOrganisationImage,
  removeOrganisationImage,
  fetchOrganisationImage,
  listDeletedProjects,
  restoreProject,
  describeError,
  isUnavailable,
  type OrganisationDto,
  type ProjectDto,
  type OrgManagerDto,
} from '@/api/catalogue'
import { FolderOpen, Plus, UserPlus, Users } from 'lucide-vue-next'
import { Alert } from '@/components/ui/alert'
import { StatusBadge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field } from '@/components/ui/field'
import { ConfirmDialog } from '@/components/ui/dialog'
import { EmptyState, PageHeader, Skeleton } from '@/components/ui/page'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import ProjectRow from '@/components/ProjectRow.vue'
import RowListSkeleton from '@/components/RowListSkeleton.vue'
import CreateProjectDialog from '@/components/CreateProjectDialog.vue'
import { useCreateQuery } from '@/lib/useCreateQuery'
import { useAuthedImage } from '@/lib/useAuthedImage'
import { isEmail } from '@/lib/email'
import { monogram } from '@/lib/tools'

const route = useRoute()
const router = useRouter()
const authzStore = useAuthzStore()
const orgId = route.params.orgId as string

const org = ref<OrganisationDto | null>(null)
const projects = ref<ProjectDto[]>([])
const loading = ref(true)
const error = ref<string | null>(null)
const actionError = ref<string | null>(null)

// Managers of this org (or admins) administer managers + the image. Deleting an org is admin-only.
const canManage = computed(() => authzStore.can('create', { orgId }))
const isAdmin = computed(() => !!authzStore.context?.platformAdmin)

// Editing the name is admin-only (same authority as creating an organisation); slug is immutable.
const editName = ref('')
const savingDetails = ref(false)

const managers = ref<OrgManagerDto[]>([])
const managerEmail = ref('')
const assigning = ref(false)
const managerError = ref<string | null>(null)

// Soft-deleted projects (admin restore view).
const deletedProjects = ref<ProjectDto[]>([])
const restoringId = ref<string | null>(null)

// Branding image (bearer-fetched as an object URL — see useAuthedImage).
const orgImage = useAuthedImage(
  () => fetchOrganisationImage(orgId),
  computed(() => !!org.value?.hasImage),
)
const fileInput = ref<HTMLInputElement | null>(null)
const imageBusy = ref(false)

// One shared confirmation dialog drives every destructive action on this page.
const confirm = ref<{
  title: string
  description?: string
  confirmLabel?: string
  run: () => Promise<void>
} | null>(null)
const confirmBusy = ref(false)
// The open tab lives in the URL (?tab=managers) so links, reloads and the post-create hand-off land
// on the right one.
const TABS = ['projects', 'managers', 'settings'] as const
const tab = ref<string>(
  TABS.includes(route.query.tab as (typeof TABS)[number]) ? (route.query.tab as string) : 'projects',
)
watch(tab, (value) => {
  router.replace({ query: { ...route.query, tab: value === 'projects' ? undefined : value, created: undefined } })
})
// Set by CreateOrganisation: show a one-off hint to hand the new organisation to a manager.
const justCreated = route.query.created === '1'
const unavailable = ref(false)
const creating = useCreateQuery()
const confirmError = ref<string | null>(null)

async function loadManagers() {
  if (!canManage.value) return
  managers.value = await listOrgManagers(orgId)
}

async function loadDeletedProjects() {
  if (!isAdmin.value) return
  deletedProjects.value = await listDeletedProjects(orgId)
}

async function load() {
  loading.value = true
  error.value = null
  try {
    await authzStore.load()
    const [o, p] = await Promise.all([getOrganisation(orgId), listProjects(orgId)])
    org.value = o
    editName.value = o.name
    projects.value = p
    await Promise.all([loadManagers(), loadDeletedProjects()])
  } catch (e) {
    error.value = describeError(e)
    unavailable.value = isUnavailable(e)
  } finally {
    loading.value = false
  }
}

async function assignManager() {
  if (!isEmail(managerEmail.value)) {
    managerError.value = 'Enter a full email address, like name@museum.org.'
    return
  }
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

async function saveDetails() {
  savingDetails.value = true
  actionError.value = null
  try {
    org.value = await updateOrganisation(orgId, { name: editName.value.trim() })
    editName.value = org.value.name
  } catch (e) {
    actionError.value = describeError(e)
  } finally {
    savingDetails.value = false
  }
}

function askRemoveManager(m: OrgManagerDto) {
  confirm.value = {
    title: 'Remove this manager?',
    description: `${m.displayName ?? m.email ?? m.userId} will no longer manage this organisation.`,
    confirmLabel: 'Remove',
    run: async () => {
      await removeOrgManager(orgId, m.userId)
      await loadManagers()
    },
  }
}

async function onImageSelected(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  imageBusy.value = true
  actionError.value = null
  try {
    org.value = await uploadOrganisationImage(orgId, file)
    orgImage.reload()
  } catch (err) {
    actionError.value = describeError(err)
  } finally {
    imageBusy.value = false
    if (fileInput.value) fileInput.value.value = ''
  }
}

function askRemoveImage() {
  confirm.value = {
    title: 'Remove image?',
    description: 'The branding image will be removed from this organisation.',
    confirmLabel: 'Remove',
    run: async () => {
      await removeOrganisationImage(orgId)
      if (org.value) org.value.hasImage = false
      orgImage.reload()
    },
  }
}

function askDeleteOrg() {
  confirm.value = {
    title: 'Delete this organisation?',
    description: `“${org.value?.name}” will be deleted and hidden. An administrator can restore it later.`,
    confirmLabel: 'Delete organisation',
    run: async () => {
      await deleteOrganisation(orgId)
      router.push({ name: 'organisations' })
    },
  }
}

async function restore(projectId: string) {
  restoringId.value = projectId
  actionError.value = null
  try {
    await restoreProject(projectId)
    await Promise.all([
      listProjects(orgId).then((p) => (projects.value = p)),
      loadDeletedProjects(),
    ])
  } catch (e) {
    actionError.value = describeError(e)
  } finally {
    restoringId.value = null
  }
}

async function runConfirm() {
  if (!confirm.value) return
  confirmBusy.value = true
  confirmError.value = null
  try {
    await confirm.value.run()
    confirm.value = null
  } catch (e) {
    // Keep the dialog open and show why it failed (e.g. 409 "must keep at least one manager"),
    // otherwise the message renders behind the modal and the user only sees a console error.
    confirmError.value = describeError(e)
  } finally {
    confirmBusy.value = false
  }
}

onMounted(load)
</script>

<template>
  <div class="space-y-8">
    <div v-if="loading" class="space-y-8" aria-busy="true">
      <div class="flex items-center gap-4">
        <Skeleton class="h-16 w-16" />
        <div class="space-y-2">
          <Skeleton class="h-7 w-64" />
          <Skeleton class="h-4 w-40" />
        </div>
      </div>
      <RowListSkeleton />
    </div>

    <template v-else-if="error && unavailable">
      <PageHeader title="This organisation isn't available to you" />
      <p class="max-w-prose text-sm text-body">
        It may have been deleted, or you don't manage it or have a project in it.
      </p>
      <RouterLink to="/orgs" :class="buttonVariants({ variant: 'outline' })">Back to organisations</RouterLink>
    </template>

    <template v-else-if="error">
      <PageHeader title="Organisation" :crumbs="[{ label: 'Organisations', to: '/orgs' }, { label: 'Organisation' }]" />
      <Alert variant="error" title="This organisation couldn't be loaded">
        {{ error }}
        <template #action>
          <Button variant="ghost" size="sm" @click="load">Try again</Button>
        </template>
      </Alert>
    </template>

    <template v-else-if="org">
      <PageHeader :title="org.name" :crumbs="[{ label: 'Organisations', to: '/orgs' }, { label: org.name }]">
        <template #media>
          <span
            class="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden bg-muted text-lg font-extrabold text-primary ring-1 ring-inset ring-black/5"
            aria-hidden="true"
          >
            {{ monogram(org.name) }}
            <img v-if="orgImage.url.value" :src="orgImage.url.value" alt="" class="absolute inset-0 h-full w-full object-cover" />
          </span>
        </template>
        <template #description>
          <span class="inline-flex flex-wrap items-center gap-2">
            {{ projects.length === 1 ? '1 project' : `${projects.length} projects` }}
            <StatusBadge :status="org.status" />
          </span>
        </template>
        <template #actions>
          <Button v-if="canManage && tab === 'projects'" variant="primary" @click="creating = true">
            <Plus aria-hidden="true" /> New project
          </Button>
        </template>
      </PageHeader>

      <Alert v-if="actionError" variant="error">{{ actionError }}</Alert>

      <Tabs v-model="tab" class="space-y-6">
        <TabsList v-if="canManage">
          <TabsTrigger value="projects">Projects</TabsTrigger>
          <TabsTrigger value="managers">Managers</TabsTrigger>
          <TabsTrigger value="settings">Settings</TabsTrigger>
        </TabsList>

        <TabsContent value="projects" class="space-y-8">
          <ul v-if="projects.length" class="panel divide-y overflow-hidden">
            <ProjectRow v-for="project in projects" :key="project.id" :project="project" />
          </ul>
          <EmptyState
            v-else
            :icon="FolderOpen"
            title="No projects in this organisation yet"
            :text="
              canManage
                ? 'A project is a visitor experience built with one authoring tool. Create one, then invite curators to it.'
                : 'Projects will appear here once a manager creates them.'
            "
          />

          <!-- Deleted projects (platform admins only): restore from here. -->
          <section v-if="isAdmin && deletedProjects.length" aria-labelledby="deleted-title" class="space-y-3">
            <h2 id="deleted-title" class="section-title">Deleted projects</h2>
            <ul class="panel divide-y overflow-hidden">
              <li v-for="project in deletedProjects" :key="project.id" class="flex items-center gap-4 px-4 py-3.5 sm:px-5">
                <div class="min-w-0 flex-1">
                  <p class="truncate text-sm font-bold text-muted-foreground line-through decoration-1">{{ project.name }}</p>
                  <p class="truncate text-xs text-muted-foreground">{{ project.tool.name }}</p>
                </div>
                <Button variant="outline" size="sm" :disabled="restoringId === project.id" @click="restore(project.id)">
                  {{ restoringId === project.id ? 'Restoring…' : 'Restore' }}
                </Button>
              </li>
            </ul>
          </section>
        </TabsContent>

        <!-- Organisation managers (managers of this org, and admins, only). -->
        <TabsContent v-if="canManage" value="managers" class="space-y-6">
          <Alert v-if="justCreated" variant="success" title="Organisation created">
            Now add the person who will manage it. Managers create projects and invite curators.
          </Alert>

          <form class="panel space-y-3 p-5" novalidate @submit.prevent="assignManager">
            <h2 class="section-title">Add a manager</h2>
            <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-2">
              <Field
                id="manager-email"
                label="Email address"
                hint="The person must have signed in to UNICHE at least once, so their account exists."
                :error="managerError"
                class="flex-1"
                v-slot="{ describedBy, invalid }"
              >
                <Input
                  id="manager-email"
                  v-model="managerEmail"
                  type="email"
                  autocomplete="email"
                  placeholder="person@museum.org"
                  :aria-describedby="describedBy"
                  :aria-invalid="invalid"
                />
              </Field>
              <!-- Offset by the label row so the button lines up with the input on wide screens. -->
              <Button type="submit" :disabled="assigning" class="sm:mt-[30px]">
                <UserPlus aria-hidden="true" />
                {{ assigning ? 'Adding…' : 'Add manager' }}
              </Button>
            </div>
          </form>

          <section aria-labelledby="managers-title" class="space-y-3">
            <h2 id="managers-title" class="section-title">Current managers</h2>
            <EmptyState
              v-if="!managers.length"
              :icon="Users"
              title="No manager yet"
              text="Add the person who will run this organisation. Until then only platform administrators can manage it."
            />
            <ul v-else class="panel divide-y overflow-hidden">
              <li v-for="m in managers" :key="m.userId" class="flex items-center gap-4 px-4 py-3.5 sm:px-5">
                <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-extrabold text-white" aria-hidden="true">
                  {{ monogram(m.displayName ?? m.email ?? '?') }}
                </span>
                <div class="min-w-0 flex-1">
                  <p class="truncate text-sm font-bold text-foreground">{{ m.displayName ?? m.email ?? m.userId }}</p>
                  <p v-if="m.email" class="truncate text-xs text-muted-foreground">{{ m.email }}</p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  :disabled="managers.length === 1"
                  :aria-describedby="managers.length === 1 ? 'last-manager-hint' : undefined"
                  @click="askRemoveManager(m)"
                >
                  Remove
                </Button>
              </li>
            </ul>
            <p v-if="managers.length === 1" id="last-manager-hint" class="text-xs text-muted-foreground">
              An organisation needs at least one manager. Add another manager before removing this one.
            </p>
          </section>
        </TabsContent>

        <TabsContent v-if="canManage" value="settings" class="space-y-6">
          <!-- Rename (platform admins only: same authority as creating an organisation). -->
          <form v-if="isAdmin" class="panel space-y-5 p-5" @submit.prevent="saveDetails">
            <h2 class="section-title">Details</h2>
            <Field id="edit-org-name" label="Name">
              <Input id="edit-org-name" v-model="editName" autocomplete="organization" />
            </Field>
            <Field id="edit-org-slug" label="Slug" hint="Used in links and identifiers, so it can't be changed." v-slot="{ describedBy }">
              <Input id="edit-org-slug" :model-value="org.slug" disabled :aria-describedby="describedBy" />
            </Field>
            <div class="flex justify-end">
              <Button type="submit" :disabled="savingDetails || !editName.trim() || editName === org.name">
                {{ savingDetails ? 'Saving…' : 'Save changes' }}
              </Button>
            </div>
          </form>

          <section class="panel flex flex-wrap items-center gap-4 p-5">
            <span class="relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted font-extrabold text-primary" aria-hidden="true">
              {{ org.name.charAt(0).toUpperCase() }}
              <img v-if="orgImage.url.value" :src="orgImage.url.value" alt="" class="absolute inset-0 h-full w-full object-cover" />
            </span>
            <div class="min-w-0 flex-1">
              <h2 class="section-title">Branding image</h2>
              <p class="text-xs text-muted-foreground">Shown next to the organisation's name. PNG, JPEG or WebP, up to 2&nbsp;MB.</p>
            </div>
            <div class="flex gap-2">
              <input
                ref="fileInput"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                class="hidden"
                @change="onImageSelected"
              />
              <Button v-if="org.hasImage" variant="ghost" size="sm" :disabled="imageBusy" @click="askRemoveImage">Remove</Button>
              <Button variant="outline" size="sm" :disabled="imageBusy" @click="fileInput?.click()">
                {{ imageBusy ? 'Uploading…' : org.hasImage ? 'Replace' : 'Upload' }}
              </Button>
            </div>
          </section>

          <section v-if="isAdmin" class="panel flex flex-wrap items-center gap-4 border-destructive/30 p-5">
            <div class="min-w-0 flex-1">
              <h2 class="section-title">Delete organisation</h2>
              <p class="text-xs text-muted-foreground">
                <template v-if="projects.length">Delete its {{ projects.length === 1 ? 'project' : `${projects.length} projects` }} first.</template>
                <template v-else>It will be hidden from everyone. An administrator can restore it.</template>
              </p>
            </div>
            <Button variant="destructive-outline" size="sm" :disabled="projects.length > 0" @click="askDeleteOrg">
              Delete organisation
            </Button>
          </section>
        </TabsContent>
      </Tabs>
    </template>

    <CreateProjectDialog v-if="canManage" v-model:open="creating" :org-id="orgId" :org-name="org?.name" />

    <ConfirmDialog
      :open="!!confirm"
      :title="confirm?.title ?? ''"
      :description="confirm?.description"
      :confirm-label="confirm?.confirmLabel"
      :busy="confirmBusy"
      :error="confirmError"
      @update:open="(v) => { if (!v) { confirm = null; confirmError = null } }"
      @confirm="runConfirm"
    />
  </div>
</template>
