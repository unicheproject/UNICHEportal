<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useAuthzStore } from '@/stores/authz'
import {
  getProject,
  getOrganisation,
  listProjectInvitations,
  issueInvitation,
  revokeInvitation,
  updateProject,
  deleteProject,
  uploadProjectImage,
  removeProjectImage,
  fetchProjectImage,
  describeError,
  isUnavailable,
  type ProjectDto,
  type OrganisationDto,
  type InvitationSummaryDto,
  type IssuedInvitationDto,
} from '@/api/catalogue'
import { ArrowUpRight, Check, Copy, Mail, Send } from 'lucide-vue-next'
import ToolChip from '@/components/ToolChip.vue'
import { Alert } from '@/components/ui/alert'
import { Badge, StatusBadge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field } from '@/components/ui/field'
import { ConfirmDialog } from '@/components/ui/dialog'
import { EmptyState, PageHeader, Skeleton } from '@/components/ui/page'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAuthedImage } from '@/lib/useAuthedImage'
import { formatDate } from '@/lib/format'
import { isEmail } from '@/lib/email'
import { monogram, toolColour, toolUrl } from '@/lib/tools'

const route = useRoute()
const router = useRouter()
const authzStore = useAuthzStore()
const orgId = route.params.orgId as string
const projectId = route.params.projectId as string

const project = ref<ProjectDto | null>(null)
/** The owning tool's address in this environment; null hides the "Open" button. */
const openUrl = computed(() => (project.value ? toolUrl(project.value.tool.slug) : null))
const invitations = ref<InvitationSummaryDto[]>([])
const loading = ref(true)
const error = ref<string | null>(null)

// What the viewer may do. The Catalogue sends `permissions` with the project; `can()` is the fallback
// for an older Catalogue. Either way it is only a UI hint: the Catalogue enforces every action.
//   edit    name and image (and content in the tool): managers, curators, the creator, admins
//   delete  managers of the organisation and admins — never just the creator
//   invite  managers, the project's creator, admins
const projectRef = { projectId, orgId }
const canEdit = computed(() => project.value?.permissions?.edit ?? authzStore.can('editProject', projectRef))
const canDelete = computed(() => project.value?.permissions?.delete ?? authzStore.can('deleteProject', projectRef))
const canInvite = computed(() => project.value?.permissions?.inviteCurators ?? authzStore.can('inviteCurators', projectRef))

// The slug/tool are immutable; only the name is edited here.
const editName = ref('')
const savingDetails = ref(false)

const email = ref('')
const sending = ref(false)
const inviteError = ref<string | null>(null)
// Links created on this page visit. The Catalogue stores only a hash of each token, so a link can
// be shown once and never again: keep every one issued here visible until the user leaves.
const issued = ref<IssuedInvitationDto[]>([])
const copiedId = ref<string | null>(null)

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
const confirmError = ref<string | null>(null)

function acceptLink(inv: IssuedInvitationDto): string {
  return `${window.location.origin}/invitations/accept?token=${inv.token}`
}

const unavailable = ref(false)

const org = ref<OrganisationDto | null>(null)
const tab = ref('overview')

/** The viewer's relation to this project, in plain words. */
const roleLabel = computed(() => {
  const ctx = authzStore.context
  if (ctx?.platformAdmin) return 'Platform admin'
  if (ctx?.managedOrganisations.includes(orgId)) return 'Manager'
  const roles: string[] = []
  if (ctx?.createdProjects?.some((p) => p.projectId === projectId)) roles.push('Creator')
  if (ctx?.projectMemberships.some((p) => p.projectId === projectId)) roles.push('Curator')
  return roles.length ? roles.join(' and ') : null
})

async function loadInvitations() {
  if (!canInvite.value) return
  invitations.value = await listProjectInvitations(projectId)
}

function askRevoke(inv: InvitationSummaryDto) {
  confirm.value = {
    title: 'Cancel this invitation?',
    description: `The link sent to ${inv.email} will stop working.`,
    confirmLabel: 'Cancel invitation',
    run: async () => {
      await revokeInvitation(inv.id)
      await loadInvitations()
    },
  }
}

async function load() {
  loading.value = true
  error.value = null
  try {
    await authzStore.load()
    project.value = await getProject(projectId)
    editName.value = project.value.name
    // The organisation name is only for display; a failed lookup must not block the page.
    getOrganisation(orgId)
      .then((o) => (org.value = o))
      .catch(() => {})
    await loadInvitations()
  } catch (e) {
    error.value = describeError(e)
    unavailable.value = isUnavailable(e)
  } finally {
    loading.value = false
  }
}

async function invite() {
  if (!isEmail(email.value)) {
    inviteError.value = 'Enter a full email address, like name@museum.org.'
    return
  }
  sending.value = true
  inviteError.value = null
  try {
    issued.value = [await issueInvitation(projectId, email.value.trim()), ...issued.value]
    email.value = ''
    await loadInvitations()
  } catch (e) {
    inviteError.value = describeError(e)
  } finally {
    sending.value = false
  }
}

async function copyLink(inv: IssuedInvitationDto) {
  try {
    await navigator.clipboard.writeText(acceptLink(inv))
    copiedId.value = inv.id
  } catch {
    copiedId.value = null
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
    description: `“${project.value?.name}” will be deleted and hidden. A platform admin can restore it later.`,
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
  confirmError.value = null
  try {
    await confirm.value.run()
    confirm.value = null
  } catch (e) {
    // Keep the dialog open and show why it failed, rather than behind the modal.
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
      <Skeleton class="h-40 w-full" />
    </div>

    <template v-else-if="error && unavailable">
      <PageHeader title="This project isn't available to you" />
      <p class="max-w-prose text-sm text-body">
        It may have been deleted, or you haven't joined it yet. If someone invited you, open the
        invitation link they sent, or ask them for a new one.
      </p>
      <RouterLink to="/" :class="buttonVariants({ variant: 'outline' })">Back to your projects</RouterLink>
    </template>

    <template v-else-if="error">
      <PageHeader
        title="Project"
        :crumbs="[
          { label: 'Organisations', to: '/orgs' },
          { label: org?.name ?? 'Organisation', to: `/orgs/${orgId}` },
          { label: 'Project' },
        ]"
      />
      <Alert variant="error" title="This project couldn't be loaded">
        {{ error }}
        <template #action>
          <Button variant="ghost" size="sm" @click="load">Try again</Button>
        </template>
      </Alert>
    </template>

    <template v-else-if="project">
      <PageHeader
        :title="project.name"
        :crumbs="[
          { label: 'Organisations', to: '/orgs' },
          { label: org?.name ?? 'Organisation', to: `/orgs/${orgId}` },
          { label: project.name },
        ]">
        <template #media>
          <span
            class="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden text-lg font-extrabold text-white"
            :style="{ backgroundColor: toolColour(project.tool.slug) }"
            aria-hidden="true"
          >
            {{ monogram(project.name) }}
            <img v-if="projectImage.url.value" :src="projectImage.url.value" alt="" class="absolute inset-0 h-full w-full object-cover" />
          </span>
        </template>
        <template #description>
          <span class="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
            <ToolChip :tool="project.tool" />
            <span v-if="org">{{ org.name }}</span>
          </span>
        </template>
      </PageHeader>

      <Alert v-if="actionError" variant="error">{{ actionError }}</Alert>

      <Tabs v-model="tab" class="space-y-6">
        <TabsList v-if="canInvite || canEdit">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger v-if="canInvite" value="invitations">
            Invitations
            <Badge v-if="invitations.some((i) => i.status === 'PENDING')" variant="purple" class="px-1.5 py-0.5 tracking-normal">
              {{ invitations.filter((i) => i.status === 'PENDING').length }}
            </Badge>
          </TabsTrigger>
          <TabsTrigger v-if="canEdit" value="settings">Settings</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" class="space-y-6">
          <!-- Where the work happens: the Portal's job is to get people into the right tool. -->
          <section aria-labelledby="tool-title" class="panel flex flex-wrap items-center gap-4 p-5">
            <span
              class="flex h-11 w-11 shrink-0 items-center justify-center text-xs font-extrabold text-white"
              :style="{ backgroundColor: toolColour(project.tool.slug) }"
              aria-hidden="true"
            >
              {{ project.tool.name.slice(0, 2) }}
            </span>
            <div class="min-w-0 flex-1">
              <h2 id="tool-title" class="section-title">Work on this project in {{ project.tool.name }}</h2>
              <p v-if="openUrl" class="mt-0.5 text-sm text-body">
                The content of this project is created and edited in {{ project.tool.name }}.
              </p>
              <p v-else class="mt-0.5 text-sm text-body">
                {{ project.tool.name }} isn't linked to the Portal yet, so there is no button here. Open
                {{ project.tool.name }} the way your organisation does today.
              </p>
            </div>
            <a
              v-if="openUrl"
              :href="openUrl"
              target="_blank"
              rel="noopener"
              :class="buttonVariants({ variant: 'primary' })"
            >
              Open {{ project.tool.name }}
              <ArrowUpRight aria-hidden="true" />
              <span class="sr-only">(opens in a new tab)</span>
            </a>
          </section>

          <dl class="panel grid gap-x-8 gap-y-5 p-5 sm:grid-cols-2">
            <div>
              <dt class="text-xs text-muted-foreground">Organisation</dt>
              <dd class="mt-1 text-sm font-semibold">
                <RouterLink :to="`/orgs/${orgId}`" class="text-link">{{ org?.name ?? 'Open organisation' }}</RouterLink>
              </dd>
            </div>
            <div v-if="roleLabel">
              <dt class="text-xs text-muted-foreground">Your role</dt>
              <dd class="mt-1 text-sm font-semibold text-foreground">{{ roleLabel }}</dd>
            </div>
            <div>
              <dt class="text-xs text-muted-foreground">Status</dt>
              <dd class="mt-1"><StatusBadge :status="project.status" /></dd>
            </div>
            <div v-if="canEdit">
              <dt class="text-xs text-muted-foreground">Slug (used in links)</dt>
              <dd class="mt-1 text-sm font-semibold text-foreground">{{ project.slug }}</dd>
            </div>
          </dl>
        </TabsContent>

        <!-- Invite form + this project's invitations (managers, the project's creator, admins). -->
        <TabsContent v-if="canInvite" value="invitations" class="space-y-6">
          <form class="panel space-y-3 p-5" novalidate @submit.prevent="invite">
            <h2 class="section-title">Invite a curator</h2>
            <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-2">
              <Field
                id="invite-email"
                label="Email address"
                hint="They'll join this project as a curator once they accept."
                :error="inviteError"
                class="flex-1"
                v-slot="{ describedBy, invalid }"
              >
                <Input
                  id="invite-email"
                  v-model="email"
                  type="email"
                  autocomplete="email"
                  placeholder="curator@museum.org"
                  :aria-describedby="describedBy"
                  :aria-invalid="invalid"
                />
              </Field>
              <!-- Offset by the label row so the button lines up with the input on wide screens. -->
              <Button type="submit" :disabled="sending" class="sm:mt-[30px]">
                <Send aria-hidden="true" />
                {{ sending ? 'Creating…' : 'Create invitation' }}
              </Button>
            </div>

            <!-- No email is sent yet, so surface the link for the manager to deliver manually. -->
            <Alert v-if="issued.length" variant="success" :title="issued.length === 1 ? 'Invitation created' : `${issued.length} invitations created`" class="mt-2">
              <p>
                Email delivery isn't set up yet: copy each link now and send it yourself. For security,
                a link can't be shown again after you leave this page.
              </p>
              <ul class="mt-3 space-y-2">
                <li v-for="inv in issued" :key="inv.id" class="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <span class="min-w-0 text-xs font-semibold text-foreground sm:w-48 sm:shrink-0 sm:truncate">{{ inv.email }}</span>
                  <code class="min-w-0 flex-1 truncate bg-background px-3 py-2 text-xs text-foreground ring-1 ring-inset ring-black/10">{{ acceptLink(inv) }}</code>
                  <Button size="sm" variant="outline" type="button" @click="copyLink(inv)">
                    <component :is="copiedId === inv.id ? Check : Copy" aria-hidden="true" />
                    {{ copiedId === inv.id ? 'Copied' : 'Copy link' }}
                  </Button>
                </li>
              </ul>
            </Alert>
          </form>

          <section aria-labelledby="invitations-title" class="space-y-3">
            <h2 id="invitations-title" class="section-title">Invitations for this project</h2>
            <EmptyState
              v-if="!invitations.length"
              :icon="Mail"
              title="No invitations yet"
              text="Invite curators by email above. Each invitation link works once and expires after a while."
            />
            <ul v-else class="panel divide-y overflow-hidden">
              <li v-for="inv in invitations" :key="inv.id" class="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3.5 sm:px-5">
                <div class="min-w-0 flex-1">
                  <p class="truncate text-sm font-bold text-foreground">{{ inv.email }}</p>
                  <p class="text-xs text-muted-foreground">
                    {{ inv.role.charAt(0) + inv.role.slice(1).toLowerCase() }} · Sent {{ formatDate(inv.createdAt) }} · Expires {{ formatDate(inv.expiresAt) }}
                  </p>
                </div>
                <StatusBadge :status="inv.status" />
                <Button v-if="inv.status === 'PENDING'" variant="ghost" size="sm" @click="askRevoke(inv)">Cancel</Button>
              </li>
            </ul>
          </section>
        </TabsContent>

        <TabsContent v-if="canEdit" value="settings" class="space-y-6">
          <form class="panel space-y-5 p-5" @submit.prevent="saveDetails">
            <h2 class="section-title">Details</h2>
            <Field id="edit-project-name" label="Name">
              <Input id="edit-project-name" v-model="editName" />
            </Field>
            <Field id="edit-project-slug" label="Slug" hint="Used in links and identifiers, so it can't be changed." v-slot="{ describedBy }">
              <Input id="edit-project-slug" :model-value="project.slug" disabled :aria-describedby="describedBy" />
            </Field>
            <div class="flex justify-end">
              <Button type="submit" :disabled="savingDetails || !editName.trim() || editName === project.name">
                {{ savingDetails ? 'Saving…' : 'Save changes' }}
              </Button>
            </div>
          </form>

          <section class="panel flex flex-wrap items-center gap-4 p-5">
            <span class="relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted font-extrabold text-primary" aria-hidden="true">
              {{ project.name.charAt(0).toUpperCase() }}
              <img v-if="projectImage.url.value" :src="projectImage.url.value" alt="" class="absolute inset-0 h-full w-full object-cover" />
            </span>
            <div class="min-w-0 flex-1">
              <h2 class="section-title">Branding image</h2>
              <p class="text-xs text-muted-foreground">Shown next to the project's name. PNG, JPEG or WebP, up to 2&nbsp;MB.</p>
            </div>
            <div class="flex gap-2">
              <input
                ref="fileInput"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                class="hidden"
                @change="onImageSelected"
              />
              <Button v-if="project.hasImage" variant="ghost" size="sm" :disabled="imageBusy" @click="askRemoveImage">Remove</Button>
              <Button variant="outline" size="sm" :disabled="imageBusy" @click="fileInput?.click()">
                {{ imageBusy ? 'Uploading…' : project.hasImage ? 'Replace' : 'Upload' }}
              </Button>
            </div>
          </section>

          <section v-if="canDelete" class="panel flex flex-wrap items-center gap-4 border-destructive/30 p-5">
            <div class="min-w-0 flex-1">
              <h2 class="section-title">Delete project</h2>
              <p class="text-xs text-muted-foreground">It will be hidden from the organisation. A platform admin can restore it.</p>
            </div>
            <Button variant="destructive-outline" size="sm" @click="askDeleteProject">Delete project</Button>
          </section>
        </TabsContent>
      </Tabs>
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
