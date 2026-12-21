import axios, { type AxiosInstance } from 'axios'
import { config } from '@/config'
import { getToken, login } from '@/platform/auth'
import type { AuthorizationContext } from '@/platform/authz/types'
import type { AuthorizationFetchResult } from '@/platform/authz/cache'

/** Typed Catalogue client. Attaches the bearer token and re-logs-in on 401. */
const http: AxiosInstance = axios.create({ baseURL: `${config.catalogueUrl}/api/v1` })

http.interceptors.request.use(async (req) => {
  const token = await getToken()
  if (token) {
    req.headers.Authorization = `Bearer ${token}`
  }
  return req
})

http.interceptors.response.use(
  (res) => res,
  (error) => {
    if (error.response?.status === 401) {
      // Token rejected (expired/invalid) — bounce through the IdP again.
      login(window.location.pathname)
    }
    return Promise.reject(error)
  },
)

export async function fetchAuthorization(etag?: string): Promise<AuthorizationFetchResult> {
  const res = await http.get<AuthorizationContext>('/me/authorization', {
    headers: etag ? { 'If-None-Match': etag } : undefined,
    validateStatus: (s) => s === 200 || s === 304,
  })
  return {
    status: res.status,
    data: res.status === 200 ? res.data : undefined,
    etag: res.headers['etag'],
  }
}

/** What the caller may do in an organisation, computed by the Catalogue (a UI hint). */
export interface OrganisationPermissions {
  /** Managers, members and admins. */
  createProject: boolean
  /** Managers and admins: invitations, appointments, role changes, removals, member directory. */
  manageMembers: boolean
}

export interface OrganisationDto {
  id: string
  name: string
  slug: string
  status: string
  hasImage?: boolean
  createdAt?: string
  updatedAt?: string
  /** Absent when talking to a Catalogue older than the role model. */
  permissions?: OrganisationPermissions
}

export interface ToolDto {
  id: string
  slug: string
  name: string
  category: string
  runtimeApiUrl?: string | null
  status: string
}

/** What the caller may do with a project, computed by the Catalogue (a UI hint). */
export interface ProjectPermissions {
  /** Name, image and content in the tool. */
  edit: boolean
  delete: boolean
  inviteCurators: boolean
}

export interface ProjectDto {
  id: string
  orgId: string
  name: string
  slug: string
  status: string
  hasImage?: boolean
  tool: ToolDto
  createdAt?: string
  updatedAt?: string
  /** User id of the creator; null for projects created before this was recorded. */
  createdBy?: string | null
  /** Absent when talking to a Catalogue older than the role model. */
  permissions?: ProjectPermissions
}

export interface CreateNamedRequest {
  name: string
  slug: string
}

/** A project is bound to exactly one authoring tool, chosen from the registry by slug. */
export interface CreateProjectRequest extends CreateNamedRequest {
  toolSlug: string
}

export async function listOrganisations(): Promise<OrganisationDto[]> {
  const res = await http.get<OrganisationDto[]>('/organisations')
  return res.data
}

export async function getOrganisation(orgId: string): Promise<OrganisationDto> {
  const res = await http.get<OrganisationDto>(`/organisations/${orgId}`)
  return res.data
}

export async function createOrganisation(body: CreateNamedRequest): Promise<OrganisationDto> {
  const res = await http.post<OrganisationDto>('/organisations', body)
  return res.data
}

/** Edit an organisation's name (platform admin only); the slug is immutable. */
export async function updateOrganisation(orgId: string, body: { name: string }): Promise<OrganisationDto> {
  const res = await http.put<OrganisationDto>(`/organisations/${orgId}`, body)
  return res.data
}

/** Soft-delete an empty organisation (platform admin only). */
export async function deleteOrganisation(orgId: string): Promise<void> {
  await http.delete(`/organisations/${orgId}`)
}

/** Soft-deleted organisations awaiting restore (platform admin only). */
export async function listDeletedOrganisations(): Promise<OrganisationDto[]> {
  const res = await http.get<OrganisationDto[]>('/organisations/deleted')
  return res.data
}

/** Restore a soft-deleted organisation (platform admin only). */
export async function restoreOrganisation(orgId: string): Promise<OrganisationDto> {
  const res = await http.post<OrganisationDto>(`/organisations/${orgId}/restore`)
  return res.data
}

/** Set or replace the organisation's branding image (manager-of-org or admin). */
export async function uploadOrganisationImage(orgId: string, file: File): Promise<OrganisationDto> {
  const form = new FormData()
  form.append('file', file)
  const res = await http.post<OrganisationDto>(`/organisations/${orgId}/image`, form)
  return res.data
}

/** Remove the organisation's branding image (manager-of-org or admin). */
export async function removeOrganisationImage(orgId: string): Promise<void> {
  await http.delete(`/organisations/${orgId}/image`)
}

/** Fetch the organisation's image bytes (bearer-authenticated; for an object URL). */
export async function fetchOrganisationImage(orgId: string): Promise<Blob> {
  const res = await http.get(`/organisations/${orgId}/image`, { responseType: 'blob' })
  return res.data as Blob
}

export async function listProjects(orgId: string): Promise<ProjectDto[]> {
  const res = await http.get<ProjectDto[]>(`/organisations/${orgId}/projects`)
  return res.data
}

export async function getProject(projectId: string): Promise<ProjectDto> {
  const res = await http.get<ProjectDto>(`/projects/${projectId}`)
  return res.data
}

export interface OrgManagerDto {
  userId: string
  email: string | null
  displayName: string | null
  grantedAt: string
}

/** List an organisation's managers (manager-of-org or admin). */
export async function listOrgManagers(orgId: string): Promise<OrgManagerDto[]> {
  const res = await http.get<OrgManagerDto[]>(`/organisations/${orgId}/managers`)
  return res.data
}

/** Assign an existing user (by email) as a manager of the organisation. */
export async function assignOrgManager(orgId: string, email: string): Promise<OrgManagerDto> {
  const res = await http.post<OrgManagerDto>(`/organisations/${orgId}/managers`, { email })
  return res.data
}

/** Remove a manager from the organisation. */
export async function removeOrgManager(orgId: string, userId: string): Promise<void> {
  await http.delete(`/organisations/${orgId}/managers/${userId}`)
}

export type OrgRole = 'MANAGER' | 'MEMBER'

/** One person in an organisation's member directory. */
export interface OrgMemberDto {
  userId: string
  email: string | null
  displayName: string | null
  role: OrgRole
  since: string
}

/** The organisation's managers and members (managers of the org and admins only). */
export async function listOrgMembers(orgId: string): Promise<OrgMemberDto[]> {
  const res = await http.get<OrgMemberDto[]>(`/organisations/${orgId}/members`)
  return res.data
}

/** Promote a member to manager, or demote a manager to member (never the last manager). */
export async function changeOrgMemberRole(orgId: string, userId: string, role: OrgRole): Promise<OrgMemberDto> {
  const res = await http.put<OrgMemberDto>(`/organisations/${orgId}/members/${userId}`, { role })
  return res.data
}

/** Remove a manager or member from the organisation (never the last manager). */
export async function removeOrgMember(orgId: string, userId: string): Promise<void> {
  await http.delete(`/organisations/${orgId}/members/${userId}`)
}

export async function createProject(
  orgId: string,
  body: CreateProjectRequest,
): Promise<ProjectDto> {
  const res = await http.post<ProjectDto>(`/organisations/${orgId}/projects`, body)
  return res.data
}

/** Edit a project's name (anyone who may edit it); slug and tool are immutable. */
export async function updateProject(projectId: string, body: { name: string }): Promise<ProjectDto> {
  const res = await http.put<ProjectDto>(`/projects/${projectId}`, body)
  return res.data
}

/** Soft-delete a project (manager-of-org or admin; never just the creator). */
export async function deleteProject(projectId: string): Promise<void> {
  await http.delete(`/projects/${projectId}`)
}

/** Soft-deleted projects in an organisation awaiting restore (platform admin only). */
export async function listDeletedProjects(orgId: string): Promise<ProjectDto[]> {
  const res = await http.get<ProjectDto[]>(`/organisations/${orgId}/projects/deleted`)
  return res.data
}

/** Restore a soft-deleted project (platform admin only). */
export async function restoreProject(projectId: string): Promise<ProjectDto> {
  const res = await http.post<ProjectDto>(`/projects/${projectId}/restore`)
  return res.data
}

/** Set or replace the project's branding image (anyone who may edit it). */
export async function uploadProjectImage(projectId: string, file: File): Promise<ProjectDto> {
  const form = new FormData()
  form.append('file', file)
  const res = await http.post<ProjectDto>(`/projects/${projectId}/image`, form)
  return res.data
}

/** Remove the project's branding image (anyone who may edit it). */
export async function removeProjectImage(projectId: string): Promise<void> {
  await http.delete(`/projects/${projectId}/image`)
}

/** Fetch the project's image bytes (bearer-authenticated; for an object URL). */
export async function fetchProjectImage(projectId: string): Promise<Blob> {
  const res = await http.get(`/projects/${projectId}/image`, { responseType: 'blob' })
  return res.data as Blob
}

export async function listTools(): Promise<ToolDto[]> {
  const res = await http.get<ToolDto[]>('/tools')
  return res.data
}

/**
 * Invitation roles: CURATOR invitations are for a project; MANAGER and MEMBER invitations are for
 * an organisation and carry no project (projectId/projectName are null).
 */
export type InvitationRole = 'CURATOR' | 'MANAGER' | 'MEMBER'

export interface InvitationLookupDto {
  projectId: string | null
  projectName: string | null
  orgId: string
  orgName: string
  email: string
  role: string
  status: 'PENDING' | 'ACCEPTED' | 'REVOKED' | 'EXPIRED'
  expiresAt: string
}

export interface AcceptInvitationResultDto {
  projectId: string | null
  projectName: string | null
  orgId: string
  role: string
  orgName?: string
}

/** Preview an invitation by its token (no side effects). */
export async function lookupInvitation(token: string): Promise<InvitationLookupDto> {
  const res = await http.get<InvitationLookupDto>('/invitations/lookup', { params: { token } })
  return res.data
}

/** Accept an invitation, binding it to the signed-in user and granting its role. */
export async function acceptInvitation(token: string): Promise<AcceptInvitationResultDto> {
  const res = await http.post<AcceptInvitationResultDto>('/invitations/accept', { token })
  return res.data
}

export interface InvitationSummaryDto {
  id: string
  projectId: string | null
  projectName: string | null
  orgId: string
  orgName: string
  email: string
  role: string
  status: 'PENDING' | 'ACCEPTED' | 'REVOKED' | 'EXPIRED'
  expiresAt: string
  createdAt: string
}

/** Invitations addressed to the signed-in user (the recipient inbox). */
export async function listReceivedInvitations(): Promise<InvitationSummaryDto[]> {
  const res = await http.get<InvitationSummaryDto[]>('/invitations')
  return res.data
}

/** Invitations the signed-in user has issued, across all their projects. */
export async function listIssuedInvitations(): Promise<InvitationSummaryDto[]> {
  const res = await http.get<InvitationSummaryDto[]>('/invitations/issued')
  return res.data
}

/** Accept a received invitation by id (the inbox has no raw token). */
export async function acceptInvitationById(id: string): Promise<AcceptInvitationResultDto> {
  const res = await http.post<AcceptInvitationResultDto>(`/invitations/${id}/accept`)
  return res.data
}

/** The result of issuing an invitation — carries the raw token exactly once (SMTP is deferred). */
export interface IssuedInvitationDto {
  id: string
  projectId: string | null
  email: string
  role: string
  status: string
  expiresAt: string
  token: string
  orgId?: string
}

/** Invitations for a single project (whoever may invite curators to it). */
export async function listProjectInvitations(projectId: string): Promise<InvitationSummaryDto[]> {
  const res = await http.get<InvitationSummaryDto[]>(`/projects/${projectId}/invitations`)
  return res.data
}

/** Invite an email to a project as curator. Returns the token to relay (no email is sent yet). */
export async function issueInvitation(projectId: string, email: string): Promise<IssuedInvitationDto> {
  const res = await http.post<IssuedInvitationDto>(`/projects/${projectId}/invitations`, { email })
  return res.data
}

/** Invite an email to an organisation as manager or member. Returns the token to relay. */
export async function issueOrganisationInvitation(
  orgId: string,
  email: string,
  role: OrgRole,
): Promise<IssuedInvitationDto> {
  const res = await http.post<IssuedInvitationDto>(`/organisations/${orgId}/invitations`, { email, role })
  return res.data
}

/** The organisation's manager/member invitations (managers of the org and admins only). */
export async function listOrganisationInvitations(orgId: string): Promise<InvitationSummaryDto[]> {
  const res = await http.get<InvitationSummaryDto[]>(`/organisations/${orgId}/invitations`)
  return res.data
}

/** Cancel a pending invitation. */
export async function revokeInvitation(id: string): Promise<InvitationSummaryDto> {
  const res = await http.post<InvitationSummaryDto>(`/invitations/${id}/revoke`)
  return res.data
}

/** The Catalogue's error envelope (common/ErrorEnvelope): code + message + per-field details. */
interface ErrorEnvelope {
  code?: string
  message?: string
  correlationId?: string
  details?: string[]
}

/**
 * Turn an axios/Catalogue error into a human message. The Catalogue returns an envelope of
 * `{ code, message, details[] }`; prefer the field-level `details`, then `message`, then a
 * status-based fallback for the cases (401/403) that have no useful body.
 */
export function describeError(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const body = error.response?.data as ErrorEnvelope | undefined
    if (body?.details?.length) return body.details.join('; ')
    if (body?.message) return body.message
    if (error.response?.status === 403) return 'You are not allowed to do that.'
    return error.message
  }
  return error instanceof Error ? error.message : 'Unexpected error'
}

/** Whether the Catalogue answered "not found" (404), and nothing else. */
export function isNotFound(error: unknown): boolean {
  return axios.isAxiosError(error) && error.response?.status === 404
}

/**
 * Whether the Catalogue answered "not found" (404) or "not allowed" (403). Both mean the same
 * thing to a user following a link: this item isn't available to them.
 */
export function isUnavailable(error: unknown): boolean {
  if (!axios.isAxiosError(error)) return false
  const status = error.response?.status
  return status === 404 || status === 403
}
