import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { AxiosError, AxiosHeaders } from 'axios'
import type { AuthorizationContext } from '@/platform/authz/types'
import type { ProjectDto } from '@/api/catalogue'

// The Catalogue client: real error helpers, mocked network calls.
vi.mock('@/api/catalogue', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/catalogue')>()),
  getProject: vi.fn(),
  getOrganisation: vi.fn(),
  listOrganisations: vi.fn(async () => []),
  listProjects: vi.fn(async () => []),
  listReceivedInvitations: vi.fn(async () => []),
  acceptInvitationById: vi.fn(),
  fetchAuthorization: vi.fn(),
}))
vi.mock('@/platform/authz', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform/authz')>()),
  authorizationCache: { get: vi.fn(), invalidate: vi.fn() },
}))
vi.mock('@/platform/auth', () => ({ initAuth: vi.fn(), profile: vi.fn(() => null), login: vi.fn(), logout: vi.fn() }))

import Dashboard from './Dashboard.vue'
import { getOrganisation, getProject } from '@/api/catalogue'
import { authorizationCache } from '@/platform/authz'

const tool = { slug: 'iguide', name: 'iGuide' }
const project = (id: string, orgId: string, name: string): ProjectDto =>
  ({ id, orgId, name, slug: id, status: 'ACTIVE', tool }) as ProjectDto

/** A curator of two projects in two organisations they do not belong to. */
const curatorContext: AuthorizationContext = {
  subject: 'cu',
  platformAdmin: false,
  managedOrganisations: [],
  memberOrganisations: [],
  createdProjects: [],
  projectMemberships: [
    { projectId: 'p-live', orgId: 'org-a', role: 'CURATOR' },
    { projectId: 'p-gone', orgId: 'org-b', role: 'CURATOR' },
  ],
} as AuthorizationContext

function httpError(status: number): AxiosError {
  return new AxiosError(`Request failed with status code ${status}`, String(status), undefined, undefined, {
    status,
    statusText: '',
    headers: {},
    config: { headers: new AxiosHeaders() },
    data: { code: 'error', message: status === 404 ? 'Project not found: p-gone' : 'Server error' },
  })
}

function mountDashboard() {
  return mount(Dashboard, {
    global: {
      stubs: {
        RouterLink: { template: '<a><slot /></a>' },
        ProjectRow: { props: ['project'], template: '<li class="project-row">{{ project.name }}</li>' },
        OrgRow: true,
        CreateOrganisationDialog: true,
        CreateProjectDialog: true,
      },
    },
  })
}

describe('Dashboard — a curator’s projects', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.mocked(authorizationCache.get).mockResolvedValue(curatorContext)
    vi.mocked(getOrganisation).mockImplementation(async (id: string) => ({ id, name: `Org ${id}` }) as never)
    vi.mocked(getProject).mockReset()
  })

  it('skips a project that answers 404 and renders the others', async () => {
    vi.mocked(getProject).mockImplementation(async (id: string) => {
      if (id === 'p-gone') throw httpError(404)
      return project(id, 'org-a', 'Live project')
    })
    const wrapper = mountDashboard()
    await flushPromises()

    expect(wrapper.findAll('.project-row').map((r) => r.text())).toEqual(['Live project'])
    expect(wrapper.text()).not.toContain('Your projects could not be loaded')
  })

  it('still shows the error state when a project fails with another status', async () => {
    vi.mocked(getProject).mockImplementation(async (id: string) => {
      if (id === 'p-gone') throw httpError(500)
      return project(id, 'org-a', 'Live project')
    })
    const wrapper = mountDashboard()
    await flushPromises()

    expect(wrapper.text()).toContain('Your projects could not be loaded')
    expect(wrapper.text()).toContain('Server error')
  })

  it('still shows the error state when the membership list cannot be loaded', async () => {
    vi.mocked(authorizationCache.get).mockRejectedValue(new Error('authorization unavailable'))
    const wrapper = mountDashboard()
    await flushPromises()

    expect(wrapper.text()).toContain('Your projects could not be loaded')
    expect(wrapper.text()).toContain('authorization unavailable')
    expect(getProject).not.toHaveBeenCalled()
  })
})
