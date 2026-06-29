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

export interface OrganisationDto {
  id: string
  name: string
  slug: string
  status: string
  createdAt?: string
  updatedAt?: string
}

export interface ToolDto {
  id: string
  slug: string
  name: string
  category: string
  oidcClientId?: string | null
  baseUrl?: string | null
  runtimeApiUrl?: string | null
  status: string
}

export interface ProjectDto {
  id: string
  orgId: string
  name: string
  slug: string
  status: string
  tool: ToolDto
  createdAt?: string
  updatedAt?: string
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

export async function createProject(
  orgId: string,
  body: CreateProjectRequest,
): Promise<ProjectDto> {
  const res = await http.post<ProjectDto>(`/organisations/${orgId}/projects`, body)
  return res.data
}

export async function listTools(): Promise<ToolDto[]> {
  const res = await http.get<ToolDto[]>('/tools')
  return res.data
}

export interface InvitationLookupDto {
  projectId: string
  projectName: string
  orgId: string
  orgName: string
  email: string
  role: string
  status: 'PENDING' | 'ACCEPTED' | 'REVOKED' | 'EXPIRED'
  expiresAt: string
}

export interface AcceptInvitationResultDto {
  projectId: string
  projectName: string
  orgId: string
  role: string
}

/** Preview an invitation by its token (no side effects). */
export async function lookupInvitation(token: string): Promise<InvitationLookupDto> {
  const res = await http.get<InvitationLookupDto>('/invitations/lookup', { params: { token } })
  return res.data
}

/** Accept an invitation, binding it to the signed-in user and creating the membership. */
export async function acceptInvitation(token: string): Promise<AcceptInvitationResultDto> {
  const res = await http.post<AcceptInvitationResultDto>('/invitations/accept', { token })
  return res.data
}

export interface InvitationSummaryDto {
  id: string
  projectId: string
  projectName: string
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
  projectId: string
  email: string
  role: string
  status: string
  expiresAt: string
  token: string
}

/** Invitations for a single project (manager-of-org or admin). */
export async function listProjectInvitations(projectId: string): Promise<InvitationSummaryDto[]> {
  const res = await http.get<InvitationSummaryDto[]>(`/projects/${projectId}/invitations`)
  return res.data
}

/** Invite an email to a project as curator. Returns the token to relay (no email is sent yet). */
export async function issueInvitation(projectId: string, email: string): Promise<IssuedInvitationDto> {
  const res = await http.post<IssuedInvitationDto>(`/projects/${projectId}/invitations`, { email })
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
