<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { storeToRefs } from 'pinia'
import { Building2, FolderOpen, Plus } from 'lucide-vue-next'
import { useAuthStore } from '@/stores/auth'
import { useAuthzStore } from '@/stores/authz'
import { useInvitationsStore } from '@/stores/invitations'
import {
  acceptInvitationById,
  describeError,
  getOrganisation,
  getProject,
  isNotFound,
  listOrganisations,
  listProjects,
  type InvitationSummaryDto,
  type OrganisationDto,
  type ProjectDto,
} from '@/api/catalogue'
import { Alert } from '@/components/ui/alert'
import { Button, buttonVariants } from '@/components/ui/button'
import { EmptyState, PageHeader } from '@/components/ui/page'
import ProjectRow from '@/components/ProjectRow.vue'
import OrgRow from '@/components/OrgRow.vue'
import RowListSkeleton from '@/components/RowListSkeleton.vue'
import CreateOrganisationDialog from '@/components/CreateOrganisationDialog.vue'
import CreateProjectDialog from '@/components/CreateProjectDialog.vue'
import { formatDate } from '@/lib/format'

/**
 * Home screen: "your work". Pending invitations first (a curator's first job), then every project
 * the user can reach with its authoring tool, then the organisations they run (managers/admins).
 */
const authStore = useAuthStore()
const authzStore = useAuthzStore()
const invitationsStore = useInvitationsStore()
const { profile } = storeToRefs(authStore)
const { context } = storeToRefs(authzStore)
const { pending } = storeToRefs(invitationsStore)

interface ProjectEntry {
  project: ProjectDto
  role: string
}

const projects = ref<ProjectEntry[]>([])
const orgs = ref<OrganisationDto[]>([])
const projectCounts = ref<Record<string, number>>({})
const loading = ref(true)
const error = ref<string | null>(null)
const acceptingId = ref<string | null>(null)
const acceptError = ref<string | null>(null)
/** Confirmation after accepting from the dashboard (announced politely to screen readers). */
const joined = ref<string | null>(null)
const creatingOrg = ref(false)
const creatingProject = ref(false)

const firstName = computed(() => profile.value?.name?.split(' ')[0] ?? null)
const isAdmin = computed(() => !!context.value?.platformAdmin)
const isManager = computed(() => (context.value?.managedOrganisations.length ?? 0) > 0)
const isMember = computed(() => (context.value?.memberOrganisations?.length ?? 0) > 0)
/** Organisations where the user may create projects: the ones they manage or are a member of. */
const creatableOrgIds = computed(() => [
  ...new Set([...(context.value?.managedOrganisations ?? []), ...(context.value?.memberOrganisations ?? [])]),
])
const orgNames = computed(() => Object.fromEntries(orgs.value.map((o) => [o.id, o.name])))

/** The one org a single-org manager or member creates projects in; drives the header CTA. */
const soleManagedOrgId = computed(() => (creatableOrgIds.value.length === 1 ? creatableOrgIds.value[0] : null))

const summary = computed(() => {
  if (loading.value) return 'Loading your projects…'
  const p = projects.value.length
  const o = new Set(projects.value.map((e) => e.project.orgId)).size
  if (!p) return 'You have no projects yet.'
  const projectsText = p === 1 ? '1 project' : `${p} projects`
  const orgsText = o === 1 ? '1 organisation' : `${o} organisations`
  return `You can work on ${projectsText} in ${orgsText}.`
})

/** Gather the projects the user reaches as a manager (all projects of managed orgs) or a member. */
async function load() {
  loading.value = true
  error.value = null
  try {
    await authzStore.load()
    const ctx = context.value
    if (!ctx) {
      error.value = authzStore.error ?? 'Could not load your access.'
      return
    }

    // Organisations shown: all of them for an admin, otherwise the ones the user manages or is a
    // member of. A member's project list from the Catalogue holds only the projects they created
    // or curate there, never the whole organisation.
    const orgList = ctx.platformAdmin
      ? await listOrganisations()
      : await Promise.all(creatableOrgIds.value.map((id) => getOrganisation(id)))

    const managedIds = new Set(ctx.managedOrganisations)
    const createdIds = new Set((ctx.createdProjects ?? []).map((p) => p.projectId))
    const curatedIds = new Set(ctx.projectMemberships.map((m) => m.projectId))
    const perOrg = await Promise.all(
      orgList.map(async (o) => ({ org: o, list: await listProjects(o.id) })),
    )
    projectCounts.value = Object.fromEntries(perOrg.map(({ org, list }) => [org.id, list.length]))

    const byId = new Map<string, ProjectEntry>()
    // Managers reach every project of their orgs; a platform admin reaches every project.
    for (const { org, list } of perOrg) {
      const orgRole = managedIds.has(org.id) ? 'MANAGER' : ctx.platformAdmin ? 'ADMIN' : null
      for (const project of list) {
        const role =
          orgRole ?? (createdIds.has(project.id) ? 'CREATOR' : curatedIds.has(project.id) ? 'CURATOR' : null)
        if (role) byId.set(project.id, { project, role })
      }
    }
    // A project that answers 404 (e.g. deleted since the authorization context was built) is
    // skipped so the others still render; any other failure still shows the error state.
    const memberProjects = await Promise.all(
      ctx.projectMemberships
        .filter((m) => !byId.has(m.projectId))
        .map(async (m): Promise<ProjectEntry | null> => {
          try {
            return { project: await getProject(m.projectId), role: m.role }
          } catch (e) {
            if (isNotFound(e)) return null
            throw e
          }
        }),
    )
    for (const entry of memberProjects) if (entry) byId.set(entry.project.id, entry)

    // Name every org a listed project belongs to, including orgs the user only has projects in.
    const known = new Set(orgList.map((o) => o.id))
    const missing = [...new Set([...byId.values()].map((e) => e.project.orgId))].filter((id) => !known.has(id))
    const extra = await Promise.all(missing.map((id) => getOrganisation(id).catch(() => null)))

    orgs.value = [...orgList, ...extra.filter((o): o is OrganisationDto => o !== null)]
    projects.value = [...byId.values()].sort((a, b) => a.project.name.localeCompare(b.project.name))
  } catch (e) {
    error.value = describeError(e)
  } finally {
    loading.value = false
  }
}

/** The organisations section lists the orgs the user manages or belongs to, not orgs they merely curate in. */
const runOrgs = computed(() => orgs.value.filter((o) => isAdmin.value || creatableOrgIds.value.includes(o.id)))

async function accept(invite: InvitationSummaryDto) {
  acceptingId.value = invite.id
  acceptError.value = null
  joined.value = null
  try {
    await acceptInvitationById(invite.id)
    joined.value = invite.projectName ?? invite.orgName
    // The grant changes the caller's authorization: refresh it, then rebuild the lists.
    await authzStore.refresh()
    await Promise.all([invitationsStore.load(), load()])
  } catch (e) {
    acceptError.value = describeError(e)
  } finally {
    acceptingId.value = null
  }
}

function pluralProjects(n: number | undefined) {
  if (n === undefined) return undefined
  return n === 1 ? '1 project' : `${n} projects`
}

onMounted(() => {
  invitationsStore.load()
  load()
})
</script>

<template>
  <div class="space-y-10">
    <PageHeader :title="firstName ? `Welcome, ${firstName}` : 'Welcome'" :description="summary">
      <template #actions>
        <Button v-if="isAdmin" variant="primary" @click="creatingOrg = true">
          <Plus aria-hidden="true" /> New organisation
        </Button>
        <Button v-else-if="soleManagedOrgId" variant="primary" @click="creatingProject = true">
          <Plus aria-hidden="true" /> New project
        </Button>
      </template>
    </PageHeader>

    <Alert v-if="error" variant="error" title="Your projects could not be loaded">
      {{ error }}
      <template #action>
        <Button variant="ghost" size="sm" @click="load">Try again</Button>
      </template>
    </Alert>

    <Alert v-if="joined" variant="success" :title="`You've joined ${joined}`">
      It's now on your dashboard.
    </Alert>

    <!-- Invitations waiting for an answer come first: accepting one is how a curator gets access. -->
    <section v-if="pending.length" aria-labelledby="invites-title" class="space-y-3">
      <h2 id="invites-title" class="section-title">Waiting for you</h2>
      <Alert v-if="acceptError" variant="error">{{ acceptError }}</Alert>
      <ul class="panel divide-y overflow-hidden border-lila/40">
        <li
          v-for="invite in pending"
          :key="invite.id"
          class="flex flex-wrap items-center gap-x-4 gap-y-3 bg-lila/[0.04] px-4 py-4 sm:px-5"
        >
          <div class="min-w-0 flex-1">
            <p class="text-sm text-body">
              You're invited to join
              <strong class="font-bold text-foreground">{{ invite.projectName ?? invite.orgName }}</strong>
              as a {{ invite.role.toLowerCase() }}.
            </p>
            <p class="mt-0.5 text-xs text-muted-foreground">
              <template v-if="invite.projectName">{{ invite.orgName }} · </template>Expires {{ formatDate(invite.expiresAt) }}
            </p>
          </div>
          <Button size="sm" :disabled="acceptingId === invite.id" @click="accept(invite)">
            {{ acceptingId === invite.id ? 'Accepting…' : 'Accept' }}
          </Button>
        </li>
      </ul>
    </section>

    <section aria-labelledby="projects-title" class="space-y-3">
      <h2 id="projects-title" class="section-title">Your projects</h2>
      <RowListSkeleton v-if="loading" />
      <ul v-else-if="projects.length" class="panel divide-y overflow-hidden">
        <ProjectRow
          v-for="entry in projects"
          :key="entry.project.id"
          :project="entry.project"
          :role="entry.role"
          :org-name="orgNames[entry.project.orgId]"
        />
      </ul>
      <EmptyState
        v-else-if="!error && (isAdmin || isManager || isMember)"
        :icon="FolderOpen"
        title="No projects yet"
        text="Each project is built with one authoring tool, such as iGuide or MuseotekBox. Create one in one of your organisations."
      >
        <template #action>
          <Button v-if="soleManagedOrgId" variant="outline" size="sm" @click="creatingProject = true">
            New project
          </Button>
          <RouterLink v-else to="/orgs" :class="buttonVariants({ variant: 'outline', size: 'sm' })">
            Go to organisations
          </RouterLink>
        </template>
      </EmptyState>
      <EmptyState
        v-else-if="!error"
        :icon="FolderOpen"
        title="No projects yet"
        :text="`Projects appear here once an organisation manager invites you to one. Ask your museum's UNICHE manager to send an invitation link for ${profile?.email ?? 'your email address'}.`"
      />
    </section>

    <section v-if="!loading && (isAdmin || isManager || isMember)" aria-labelledby="orgs-title" class="space-y-3">
      <div class="flex items-baseline justify-between gap-4">
        <h2 id="orgs-title" class="section-title">
          {{ isAdmin ? 'All organisations' : isMember ? 'Your organisations' : 'Organisations you manage' }}
        </h2>
        <RouterLink to="/orgs" class="text-link text-xs">View all</RouterLink>
      </div>
      <ul v-if="runOrgs.length" class="panel divide-y overflow-hidden">
        <OrgRow v-for="org in runOrgs.slice(0, 6)" :key="org.id" :org="org" :meta="pluralProjects(projectCounts[org.id])" />
      </ul>
      <EmptyState
        v-else
        :icon="Building2"
        title="No organisations yet"
        text="Organisations hold an institution's projects and managers. Create the first one to start."
      />
    </section>
  
    <CreateOrganisationDialog v-if="isAdmin" v-model:open="creatingOrg" />
    <CreateProjectDialog
      v-if="soleManagedOrgId"
      v-model:open="creatingProject"
      :org-id="soleManagedOrgId"
      :org-name="orgNames[soleManagedOrgId]"
    />
  </div>
</template>
