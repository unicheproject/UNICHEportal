/** The authorization context returned by the Catalogue's GET /me/authorization. */
export interface ProjectMembership {
  projectId: string
  orgId: string
  /** Always `CURATOR`: a Project Curator assignment. */
  role: string
}

/** A project the user created and still has creator rights on (they are still in its organisation). */
export interface CreatedProject {
  projectId: string
  orgId: string
}

export interface AuthorizationContext {
  subject: string
  platformAdmin: boolean
  /** Organisations the user MANAGES (Organisation Manager): they see every project there. */
  managedOrganisations: string[]
  /** Curator assignments. */
  projectMemberships: ProjectMembership[]
  /**
   * Organisations the user is a MEMBER of (Organisation Member). Optional: a Catalogue older than
   * the role model does not send it, which then reads as "none".
   */
  memberOrganisations?: string[]
  /** Projects the user created while a member; optional for the same reason. */
  createdProjects?: CreatedProject[]
  etag?: string
  ttlSeconds?: number
}

export interface ResourceRef {
  projectId?: string
  orgId?: string
}

/**
 * Actions understood by `can()`:
 * - `createProject` (orgId): managers, members, admins.
 * - `manageMembers` (orgId): invite managers/members, appoint, remove, cancel invitations, member
 *   directory — managers and admins.
 * - `viewProject` / `editProject` (projectId + orgId): managers of the org, the project's curators,
 *   its creator while a member, admins. "Edit" covers name, image and content in the tool.
 * - `deleteProject` (projectId + orgId): managers of the org and admins (never just the creator).
 * - `inviteCurators` (projectId + orgId): managers of the org, the project's creator, admins.
 * Any other string keeps the original role-uniform meaning (admin, manager of `orgId`, or curator
 * of `projectId`), so existing callers behave as before.
 */
export type Action =
  | 'createProject'
  | 'manageMembers'
  | 'viewProject'
  | 'editProject'
  | 'deleteProject'
  | 'inviteCurators'
  | (string & {})
