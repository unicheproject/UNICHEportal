<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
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
  fetchProjectImage,
  listDeletedProjects,
  restoreProject,
  describeError,
  type OrganisationDto,
  type ProjectDto,
  type OrgManagerDto,
} from '@/api/catalogue'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/dialog'
import { AuthedImage } from '@/components/ui/image'
import { useAuthedImage } from '@/lib/useAuthedImage'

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
  } finally {
    loading.value = false
  }
}

async function assignManager() {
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
  <div class="space-y-6">
    <RouterLink to="/orgs" class="text-sm text-muted-foreground hover:underline">
      ← Organisations
    </RouterLink>

    <p v-if="loading" class="text-sm text-muted-foreground">Loading…</p>
    <p v-else-if="error" class="text-sm text-destructive">{{ error }}</p>

    <template v-else-if="org">
      <div class="flex items-start justify-between">
        <div class="flex items-start gap-4">
          <img
            v-if="orgImage.url.value"
            :src="orgImage.url.value"
            :alt="`${org.name} image`"
            class="h-16 w-16 shrink-0 rounded-md border object-cover"
          />
          <div>
            <h1 class="text-2xl font-bold">{{ org.name }}</h1>
            <p class="text-sm text-muted-foreground">{{ org.slug }} · {{ org.status }}</p>
          </div>
        </div>
        <RouterLink
          v-if="canManage"
          :to="`/orgs/${orgId}/projects/new`"
          :class="buttonVariants()"
        >
          New project
        </RouterLink>
      </div>

      <p v-if="actionError" class="text-sm text-destructive">{{ actionError }}</p>

      <!-- Edit organisation details (platform admins only — same authority as creating one). -->
      <Card v-if="isAdmin">
        <CardHeader><CardTitle>Edit organisation</CardTitle></CardHeader>
        <CardContent>
          <form class="space-y-4" @submit.prevent="saveDetails">
            <div class="space-y-1.5">
              <label for="edit-org-name" class="text-sm font-medium">Name</label>
              <Input id="edit-org-name" v-model="editName" />
            </div>
            <div class="space-y-1.5">
              <label for="edit-org-slug" class="text-sm font-medium">Slug</label>
              <Input id="edit-org-slug" :model-value="org.slug" disabled />
              <p class="text-xs text-muted-foreground">The slug is fixed and cannot be changed.</p>
            </div>
            <div class="flex justify-end">
              <Button type="submit" :disabled="savingDetails || !editName || editName === org.name">
                {{ savingDetails ? 'Saving…' : 'Save changes' }}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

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
                <div class="flex items-center gap-3">
                  <AuthedImage
                    v-if="project.hasImage"
                    :loader="() => fetchProjectImage(project.id)"
                    :alt="`${project.name} image`"
                    class="h-10 w-10 shrink-0 rounded-md border"
                  />
                  <CardTitle>{{ project.name }}</CardTitle>
                </div>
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

      <!-- Deleted projects (platform admins only) — restore from here. -->
      <section v-if="isAdmin && deletedProjects.length" class="space-y-3">
        <h2 class="text-lg font-semibold">Deleted projects</h2>
        <Card v-for="project in deletedProjects" :key="project.id">
          <CardContent class="flex items-center justify-between py-4 text-sm">
            <div>
              <div class="font-medium">{{ project.name }}</div>
              <div class="text-muted-foreground">{{ project.slug }} · {{ project.tool.name }}</div>
            </div>
            <Button
              variant="outline"
              size="sm"
              :disabled="restoringId === project.id"
              @click="restore(project.id)"
            >
              {{ restoringId === project.id ? 'Restoring…' : 'Restore' }}
            </Button>
          </CardContent>
        </Card>
      </section>

      <!-- Organisation managers (managers of this org, and admins, only). -->
      <section v-if="canManage" class="space-y-3">
        <h2 class="text-lg font-semibold">Managers</h2>

        <Card>
          <CardContent class="space-y-4 pt-6">
            <form class="flex items-start gap-2" @submit.prevent="assignManager">
              <div class="flex-1">
                <Input v-model="managerEmail" type="email" placeholder="person@example.org" />
              </div>
              <Button type="submit" :disabled="assigning || !managerEmail">
                {{ assigning ? 'Adding…' : 'Add manager' }}
              </Button>
            </form>
            <p class="text-xs text-muted-foreground">
              The person must have signed in to the platform at least once.
            </p>
            <p v-if="managerError" class="text-sm text-destructive">{{ managerError }}</p>
          </CardContent>
        </Card>

        <Card v-for="m in managers" :key="m.userId">
          <CardContent class="flex items-center justify-between py-4 text-sm">
            <div>
              <div class="font-medium">{{ m.displayName ?? m.email ?? m.userId }}</div>
              <div class="text-muted-foreground">{{ m.email }}</div>
            </div>
            <Button variant="outline" size="sm" @click="askRemoveManager(m)">Remove</Button>
          </CardContent>
        </Card>
      </section>

      <!-- Branding image (managers/admins) + organisation delete (admins only). -->
      <section v-if="canManage" class="space-y-3">
        <h2 class="text-lg font-semibold">Settings</h2>
        <Card>
          <CardContent class="space-y-4 pt-6">
            <div class="flex items-center justify-between">
              <div class="text-sm">
                <div class="font-medium">Branding image</div>
                <div class="text-muted-foreground">PNG, JPEG or WebP, up to 2&nbsp;MB.</div>
              </div>
              <div class="flex gap-2">
                <input
                  ref="fileInput"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  class="hidden"
                  @change="onImageSelected"
                />
                <Button variant="outline" size="sm" :disabled="imageBusy" @click="fileInput?.click()">
                  {{ imageBusy ? 'Uploading…' : org.hasImage ? 'Replace' : 'Upload' }}
                </Button>
                <Button
                  v-if="org.hasImage"
                  variant="outline"
                  size="sm"
                  :disabled="imageBusy"
                  @click="askRemoveImage"
                >
                  Remove
                </Button>
              </div>
            </div>

            <div v-if="isAdmin" class="flex items-center justify-between border-t pt-4">
              <div class="text-sm">
                <div class="font-medium">Delete organisation</div>
                <div class="text-muted-foreground">
                  <template v-if="projects.length">Delete or move its projects first.</template>
                  <template v-else>Hidden from everyone; an admin can restore it.</template>
                </div>
              </div>
              <Button
                variant="destructive"
                size="sm"
                :disabled="projects.length > 0"
                @click="askDeleteOrg"
              >
                Delete
              </Button>
            </div>
          </CardContent>
        </Card>
      </section>
    </template>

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
