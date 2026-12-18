import type { Action, AuthorizationContext, ResourceRef } from './types'

/**
 * Evaluate the platform authorization rule against a loaded context, for UI gating only (the
 * Catalogue enforces every action). Mirrors the Catalogue's AuthorizationService:
 *
 *   admin                     everything
 *   manager of O              everything on O and its projects
 *   member of O               create projects in O; view, edit and invite curators to the projects
 *                             they created (while still a member); never delete
 *   curator of P              view and edit P (any organisation)
 *
 * Prefer the `permissions` object the Catalogue returns with each project/organisation when it is
 * at hand; use `can()` where only the context is loaded. See `Action` for the action names.
 */
export function can(
  ctx: AuthorizationContext | null | undefined,
  action: Action,
  ref: ResourceRef = {},
): boolean {
  if (!ctx) return false
  if (ctx.platformAdmin) return true

  const manager = !!ref.orgId && ctx.managedOrganisations.includes(ref.orgId)
  const member = !!ref.orgId && (ctx.memberOrganisations ?? []).includes(ref.orgId)
  const curator = !!ref.projectId && ctx.projectMemberships.some((m) => m.projectId === ref.projectId)
  const creator = !!ref.projectId && (ctx.createdProjects ?? []).some((p) => p.projectId === ref.projectId)

  switch (action) {
    case 'createProject':
      return manager || member
    case 'manageMembers':
    case 'deleteProject':
      return manager
    case 'viewProject':
    case 'editProject':
      return manager || curator || creator
    case 'inviteCurators':
      return manager || creator
    default:
      // Original role-uniform rule, kept for callers that predate the role model.
      return manager || curator
  }
}
