<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useAuthzStore } from '@/stores/authz'
import {
  getOrganisation,
  listProjects,
  assignOrgManager,
  listOrgMembers,
  changeOrgMemberRole,
  removeOrgMember,
  issueOrganisationInvitation,
  listOrganisationInvitations,
  revokeInvitation,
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
  type OrgMemberDto,
  type OrgRole,
  type InvitationSummaryDto,
  type IssuedInvitationDto,
} from '@/api/catalogue'
import { Check, Copy, FolderOpen, Mail, Plus, Send, UserPlus, Users } from 'lucide-vue-next'
import { Alert } from '@/components/ui/alert'
import { Badge, StatusBadge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field, NativeSelect } from '@/components/ui/field'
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
import { formatDate } from '@/lib/format'

const route = useRoute()
const router = useRouter()
const authzStore = useAuthzStore()
const orgId = route.params.orgId as string

const org = ref<OrganisationDto | null>(null)
const projects = ref<ProjectDto[]>([])
const loading = ref(true)
const error = ref<string | null>(null)
const actionError = ref<string | null>(null)

// What the viewer may do here. The Catalogue sends `permissions` with the organisation; `can()` is
// the fallback for an older Catalogue. A UI hint only — the Catalogue enforces every action.
//   manageMembers  managers and admins: people, invitations, image, settings tab
//   createProject  managers, members and admins
// Renaming and deleting the organisation stay platform-admin-only (isAdmin).
const canManage = computed(
  () => org.value?.permissions?.manageMembers ?? authzStore.can('manageMembers', { orgId }),
)
const canCreate = computed(
  () => org.value?.permissions?.createProject ?? authzStore.can('createProject', { orgId }),
)
const isAdmin = computed(() => !!authzStore.context?.platformAdmin)

// Editing the name is admin-only (same authority as creating an organisation); slug is immutable.
const editName = ref('')
const savingDetails = ref(false)

// People (managers/admins only). The member directory is NOT shown to members: whether they may
// see it is an open product decision, so it stays manager-only for now.
const members = ref<OrgMemberDto[]>([])
const managerCount = computed(() => members.value.filter((m) => m.role === 'MANAGER').length)
const orgInvitations = ref<InvitationSummaryDto[]>([])

// Two ways to appoint: an email invitation the recipient accepts, or direct appointment of a user
// who already has an account. The Catalogue checks both.
const inviteEmail = ref('')
const inviteRole = ref<OrgRole>('MEMBER')
const inviting = ref(false)
const inviteError = ref<string | null>(null)
// Links created on this page visit: the Catalogue stores only a hash, so each is shown once.
const issued = ref<IssuedInvitationDto[]>([])
const copiedId = ref<string | null>(null)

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
// The open tab lives in the URL (?tab=members) so links, reloads and the post-create hand-off land
// on the right one. The former "managers" tab is now part of "members"; old links still land there.
const TABS = ['projects', 'members', 'settings'] as const
const requestedTab = route.query.tab === 'managers' ? 'members' : (route.query.tab as string)
const tab = ref<string>(
  TABS.includes(requestedTab as (typeof TABS)[number]) ? requestedTab : 'projects',
)
watch(tab, (value) => {
  router.replace({ query: { ...route.query, tab: value === 'projects' ? undefined : value, created: undefined } })
})
// Set by CreateOrganisation: show a one-off hint to hand the new organisation to a manager.
const justCreated = route.query.created === '1'
const unavailable = ref(false)
const creating = useCreateQuery()
const confirmError = ref<string | null>(null)

async function loadPeople() {
  if (!canManage.value) return
  const [m, i] = await Promise.all([listOrgMembers(orgId), listOrganisationInvitations(orgId)])
  members.value = m
  orgInvitations.value = i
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
    await Promise.all([loadPeople(), loadDeletedProjects()])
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
    await loadPeople()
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

async function inviteToOrganisation() {
  if (!isEmail(inviteEmail.value)) {
    inviteError.value = 'Enter a full email address, like name@museum.org.'
    return
  }
  inviting.value = true
  inviteError.value = null
  try {
    issued.value = [await issueOrganisationInvitation(orgId, inviteEmail.value.trim(), inviteRole.value), ...issued.value]
    inviteEmail.value = ''
    await loadPeople()
  } catch (e) {
    inviteError.value = describeError(e)
  } finally {
    inviting.value = false
  }
}

function acceptLink(inv: IssuedInvitationDto): string {
  return `${window.location.origin}/invitations/accept?token=${inv.token}`
}

async function copyLink(inv: IssuedInvitationDto) {
  try {
    await navigator.clipboard.writeText(acceptLink(inv))
    copiedId.value = inv.id
  } catch {
    copiedId.value = null
  }
}

function personName(m: OrgMemberDto) {
  return m.displayName ?? m.email ?? m.userId
}

function roleName(role: string) {
  return role === 'MANAGER' ? 'Manager' : role === 'MEMBER' ? 'Member' : role.charAt(0) + role.slice(1).toLowerCase()
}

/** The last manager can be neither removed nor demoted (the Catalogue refuses it too). */
function isLastManager(m: OrgMemberDto) {
  return m.role === 'MANAGER' && managerCount.value <= 1
}

function askRemoveMember(m: OrgMemberDto) {
  confirm.value = {
    title: `Remove this ${m.role === 'MANAGER' ? 'manager' : 'member'}?`,
    description: `${personName(m)} will leave this organisation. Projects they created stay, but they lose access to them unless they curate them.`,
    confirmLabel: 'Remove',
    run: async () => {
      await removeOrgMember(orgId, m.userId)
      await loadPeople()
    },
  }
}

function askChangeRole(m: OrgMemberDto) {
  const promote = m.role === 'MEMBER'
  confirm.value = {
    title: promote ? 'Make this person a manager?' : 'Make this person a member?',
    description: promote
      ? `${personName(m)} will manage this organisation and all of its projects.`
      : `${personName(m)} will keep only the projects they created or curate.`,
    confirmLabel: promote ? 'Make manager' : 'Make member',
    run: async () => {
      await changeOrgMemberRole(orgId, m.userId, promote ? 'MANAGER' : 'MEMBER')
      await loadPeople()
    },
  }
}

function askRevoke(inv: InvitationSummaryDto) {
  confirm.value = {
    title: 'Cancel this invitation?',
    description: `The link sent to ${inv.email} will stop working.`,
    confirmLabel: 'Cancel invitation',
    run: async () => {
      await revokeInvitation(inv.id)
      await loadPeople()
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
    description: `“${org.value?.name}” will be deleted and hidden. A platform admin can restore it later.`,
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
          <Button v-if="canCreate && tab === 'projects'" variant="primary" @click="creating = true">
            <Plus aria-hidden="true" /> New project
          </Button>
        </template>
      </PageHeader>

      <Alert v-if="actionError" variant="error">{{ actionError }}</Alert>

      <Tabs v-model="tab" class="space-y-6">
        <TabsList v-if="canManage">
          <TabsTrigger value="projects">Projects</TabsTrigger>
          <TabsTrigger value="members">Members</TabsTrigger>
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
              canCreate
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

        <!-- People: managers and members (managers of this org, and admins, only). -->
        <TabsContent v-if="canManage" value="members" class="space-y-6">
          <Alert v-if="justCreated" variant="success" title="Organisation created">
            Now add the person who will manage it. Managers create projects, invite members and curators.
          </Alert>

          <!-- 1. Email invitation: the recipient must accept it. -->
          <form class="panel space-y-3 p-5" novalidate @submit.prevent="inviteToOrganisation">
            <h2 class="section-title">Invite someone</h2>
            <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-2">
              <Field
                id="org-invite-email"
                label="Email address"
                hint="They join once they accept. Members create projects and work on the ones they created; managers run the whole organisation."
                :error="inviteError"
                class="flex-1"
                v-slot="{ describedBy, invalid }"
              >
                <Input
                  id="org-invite-email"
                  v-model="inviteEmail"
                  type="email"
                  autocomplete="email"
                  placeholder="person@museum.org"
                  :aria-describedby="describedBy"
                  :aria-invalid="invalid"
                />
              </Field>
              <Field id="org-invite-role" label="Role" class="sm:w-40">
                <NativeSelect id="org-invite-role" v-model="inviteRole">
                  <option value="MEMBER">Member</option>
                  <option value="MANAGER">Manager</option>
                </NativeSelect>
              </Field>
              <!-- Offset by the label row so the button lines up with the inputs on wide screens. -->
              <Button type="submit" :disabled="inviting" class="sm:mt-[30px]">
                <Send aria-hidden="true" />
                {{ inviting ? 'Creating…' : 'Create invitation' }}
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
                  <span class="min-w-0 text-xs font-semibold text-foreground sm:w-48 sm:shrink-0 sm:truncate">{{ inv.email }} · {{ roleName(inv.role) }}</span>
                  <code class="min-w-0 flex-1 truncate bg-background px-3 py-2 text-xs text-foreground ring-1 ring-inset ring-black/10">{{ acceptLink(inv) }}</code>
                  <Button size="sm" variant="outline" type="button" @click="copyLink(inv)">
                    <component :is="copiedId === inv.id ? Check : Copy" aria-hidden="true" />
                    {{ copiedId === inv.id ? 'Copied' : 'Copy link' }}
                  </Button>
                </li>
              </ul>
            </Alert>
          </form>

          <!-- 2. Direct appointment of an existing account as manager. -->
          <form class="panel space-y-3 p-5" novalidate @submit.prevent="assignManager">
            <h2 class="section-title">Make someone a manager now</h2>
            <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-2">
              <Field
                id="manager-email"
                label="Email address"
                hint="No invitation: the person must have signed in to UNICHE at least once, so their account exists. A member is promoted."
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
              <Button type="submit" :disabled="assigning" class="sm:mt-[30px]">
                <UserPlus aria-hidden="true" />
                {{ assigning ? 'Adding…' : 'Add manager' }}
              </Button>
            </div>
          </form>

          <section aria-labelledby="members-title" class="space-y-3">
            <h2 id="members-title" class="section-title">People in this organisation</h2>
            <EmptyState
              v-if="!members.length"
              :icon="Users"
              title="No one yet"
              text="Add the person who will run this organisation. Until then only platform admins can manage it."
            />
            <ul v-else class="panel divide-y overflow-hidden">
              <li v-for="m in members" :key="m.userId" class="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5 sm:px-5">
                <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-extrabold text-white" aria-hidden="true">
                  {{ monogram(personName(m) === m.userId ? '?' : personName(m)) }}
                </span>
                <div class="min-w-0 flex-1">
                  <p class="truncate text-sm font-bold text-foreground">{{ personName(m) }}</p>
                  <p v-if="m.email" class="truncate text-xs text-muted-foreground">{{ m.email }}</p>
                </div>
                <Badge :variant="m.role === 'MANAGER' ? 'purple' : 'neutral'">{{ roleName(m.role) }}</Badge>
                <div class="flex gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    :disabled="isLastManager(m)"
                    :aria-describedby="isLastManager(m) ? 'last-manager-hint' : undefined"
                    @click="askChangeRole(m)"
                  >
                    {{ m.role === 'MEMBER' ? 'Make manager' : 'Make member' }}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    :disabled="isLastManager(m)"
                    :aria-describedby="isLastManager(m) ? 'last-manager-hint' : undefined"
                    @click="askRemoveMember(m)"
                  >
                    Remove
                  </Button>
                </div>
              </li>
            </ul>
            <p v-if="managerCount === 1" id="last-manager-hint" class="text-xs text-muted-foreground">
              An organisation needs at least one manager. Add another manager before removing or demoting this one.
            </p>
          </section>

          <section aria-labelledby="org-invitations-title" class="space-y-3">
            <h2 id="org-invitations-title" class="section-title">Invitations to this organisation</h2>
            <EmptyState
              v-if="!orgInvitations.length"
              :icon="Mail"
              title="No invitations yet"
              text="Invite managers and members by email above. Curators are invited from a project's Invitations tab."
            />
            <ul v-else class="panel divide-y overflow-hidden">
              <li v-for="inv in orgInvitations" :key="inv.id" class="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3.5 sm:px-5">
                <div class="min-w-0 flex-1">
                  <p class="truncate text-sm font-bold text-foreground">{{ inv.email }}</p>
                  <p class="text-xs text-muted-foreground">
                    {{ roleName(inv.role) }} · Sent {{ formatDate(inv.createdAt) }} · Expires {{ formatDate(inv.expiresAt) }}
                  </p>
                </div>
                <StatusBadge :status="inv.status" />
                <Button v-if="inv.status === 'PENDING'" variant="ghost" size="sm" @click="askRevoke(inv)">Cancel</Button>
              </li>
            </ul>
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
                <template v-else>It will be hidden from everyone. A platform admin can restore it.</template>
              </p>
            </div>
            <Button variant="destructive-outline" size="sm" :disabled="projects.length > 0" @click="askDeleteOrg">
              Delete organisation
            </Button>
          </section>
        </TabsContent>
      </Tabs>
    </template>

    <CreateProjectDialog v-if="canCreate" v-model:open="creating" :org-id="orgId" :org-name="org?.name" />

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
