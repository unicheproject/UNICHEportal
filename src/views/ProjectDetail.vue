<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useAuthzStore } from '@/stores/authz'
import {
  getProject,
  listProjectInvitations,
  issueInvitation,
  updateProject,
  deleteProject,
  uploadProjectImage,
  removeProjectImage,
  fetchProjectImage,
  describeError,
  type ProjectDto,
  type InvitationSummaryDto,
  type IssuedInvitationDto,
} from '@/api/catalogue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/dialog'
import { useAuthedImage } from '@/lib/useAuthedImage'
import { formatDate } from '@/lib/format'

const route = useRoute()
const router = useRouter()
const authzStore = useAuthzStore()
const orgId = route.params.orgId as string
const projectId = route.params.projectId as string

const project = ref<ProjectDto | null>(null)
const invitations = ref<InvitationSummaryDto[]>([])
const loading = ref(true)
const error = ref<string | null>(null)

// Managers of the org (or admins) may invite, manage the image, and delete the project.
const canManage = computed(() => authzStore.can('delete', { orgId }))

// Editing the name uses the same authority as creating a project; the slug/tool are immutable.
const editName = ref('')
const savingDetails = ref(false)

const email = ref('')
const sending = ref(false)
const inviteError = ref<string | null>(null)
const lastIssued = ref<IssuedInvitationDto | null>(null)
const copied = ref(false)

// Branding image (bearer-fetched as an object URL — see useAuthedImage).
const projectImage = useAuthedImage(
  () => fetchProjectImage(projectId),
  computed(() => !!project.value?.hasImage),
)
const fileInput = ref<HTMLInputElement | null>(null)
const imageBusy = ref(false)
const actionError = ref<string | null>(null)

// One shared confirmation dialog drives every destructive action on this page.
const confirm = ref<{
  title: string
  description?: string
  confirmLabel?: string
  run: () => Promise<void>
} | null>(null)
const confirmBusy = ref(false)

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
    editName.value = project.value.name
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
    copied.value = false
  }
}

async function saveDetails() {
  savingDetails.value = true
  actionError.value = null
  try {
    project.value = await updateProject(projectId, { name: editName.value.trim() })
    editName.value = project.value.name
  } catch (e) {
    actionError.value = describeError(e)
  } finally {
    savingDetails.value = false
  }
}

async function onImageSelected(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  imageBusy.value = true
  actionError.value = null
  try {
    project.value = await uploadProjectImage(projectId, file)
    projectImage.reload()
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
    description: 'The branding image will be removed from this project.',
    confirmLabel: 'Remove',
    run: async () => {
      await removeProjectImage(projectId)
      if (project.value) project.value.hasImage = false
      projectImage.reload()
    },
  }
}

function askDeleteProject() {
  confirm.value = {
    title: 'Delete this project?',
    description: `“${project.value?.name}” will be deleted and hidden. An administrator can restore it later.`,
    confirmLabel: 'Delete project',
    run: async () => {
      await deleteProject(projectId)
      router.push({ name: 'organisation', params: { orgId } })
    },
  }
}

async function runConfirm() {
  if (!confirm.value) return
  confirmBusy.value = true
  actionError.value = null
  try {
    await confirm.value.run()
    confirm.value = null
  } catch (e) {
    actionError.value = describeError(e)
  } finally {
    confirmBusy.value = false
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
      <div class="flex items-start gap-4">
        <img
          v-if="projectImage.url.value"
          :src="projectImage.url.value"
          :alt="`${project.name} image`"
          class="h-16 w-16 shrink-0 rounded-md border object-cover"
        />
        <div>
          <h1 class="text-2xl font-bold">{{ project.name }}</h1>
          <p class="text-sm text-muted-foreground">
            {{ project.slug }} · {{ project.tool.name }} · {{ project.status }}
          </p>
        </div>
      </div>

      <p v-if="actionError" class="text-sm text-destructive">{{ actionError }}</p>

      <!-- Edit project details (managers/admins only). The slug and tool cannot be changed. -->
      <Card v-if="canManage">
        <CardHeader><CardTitle>Edit project</CardTitle></CardHeader>
        <CardContent>
          <form class="space-y-4" @submit.prevent="saveDetails">
            <div class="space-y-1.5">
              <label for="edit-project-name" class="text-sm font-medium">Name</label>
              <Input id="edit-project-name" v-model="editName" />
            </div>
            <div class="space-y-1.5">
              <label for="edit-project-slug" class="text-sm font-medium">Slug</label>
              <Input id="edit-project-slug" :model-value="project.slug" disabled />
              <p class="text-xs text-muted-foreground">The slug is fixed and cannot be changed.</p>
            </div>
            <div class="flex justify-end">
              <Button type="submit" :disabled="savingDetails || !editName || editName === project.name">
                {{ savingDetails ? 'Saving…' : 'Save changes' }}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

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

      <!-- Branding image + delete (managers/admins only). -->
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
                  {{ imageBusy ? 'Uploading…' : project.hasImage ? 'Replace' : 'Upload' }}
                </Button>
                <Button
                  v-if="project.hasImage"
                  variant="outline"
                  size="sm"
                  :disabled="imageBusy"
                  @click="askRemoveImage"
                >
                  Remove
                </Button>
              </div>
            </div>

            <div class="flex items-center justify-between border-t pt-4">
              <div class="text-sm">
                <div class="font-medium">Delete project</div>
                <div class="text-muted-foreground">Hidden from the organisation; an admin can restore it.</div>
              </div>
              <Button variant="destructive" size="sm" @click="askDeleteProject">Delete</Button>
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
      @update:open="(v) => { if (!v) confirm = null }"
      @confirm="runConfirm"
    />
  </div>
</template>
