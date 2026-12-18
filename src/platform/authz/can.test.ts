import { describe, expect, it } from 'vitest'
import { can } from './can'
import type { AuthorizationContext } from './types'

const base: AuthorizationContext = {
  subject: 'sub-1',
  platformAdmin: false,
  managedOrganisations: [],
  projectMemberships: [],
}

describe('can() — platform authorization rule', () => {
  it('allows everything for a platform admin', () => {
    const ctx = { ...base, platformAdmin: true }
    expect(can(ctx, 'read', { projectId: 'p1' })).toBe(true)
    expect(can(ctx, 'write', { orgId: 'o1' })).toBe(true)
    expect(can(ctx, 'anything')).toBe(true)
    expect(can(ctx, 'deleteProject', { projectId: 'p1', orgId: 'o1' })).toBe(true)
  })

  it('allows managers on their organisation', () => {
    const ctx = { ...base, managedOrganisations: ['o1'] }
    expect(can(ctx, 'create', { orgId: 'o1' })).toBe(true)
    expect(can(ctx, 'create', { orgId: 'o2' })).toBe(false)
  })

  it('allows members on their project', () => {
    const ctx = { ...base, projectMemberships: [{ projectId: 'p1', orgId: 'o1', role: 'CURATOR' }] }
    expect(can(ctx, 'read', { projectId: 'p1' })).toBe(true)
    expect(can(ctx, 'read', { projectId: 'p2' })).toBe(false)
  })

  it('denies an unrelated user and a null context', () => {
    expect(can(base, 'read', { projectId: 'p1', orgId: 'o1' })).toBe(false)
    expect(can(null, 'read', { projectId: 'p1' })).toBe(false)
    expect(can(undefined, 'read')).toBe(false)
  })
})

describe('can() — role matrix actions', () => {
  const project = { projectId: 'p1', orgId: 'o1' }

  it('gives a manager every action in their organisation only', () => {
    const ctx = { ...base, managedOrganisations: ['o1'] }
    for (const action of ['createProject', 'manageMembers', 'viewProject', 'editProject', 'deleteProject', 'inviteCurators']) {
      expect(can(ctx, action, project)).toBe(true)
      expect(can(ctx, action, { projectId: 'p9', orgId: 'o2' })).toBe(false)
    }
  })

  it('lets a member create projects and work on the ones they created, but not delete them', () => {
    const ctx = { ...base, memberOrganisations: ['o1'], createdProjects: [{ projectId: 'p1', orgId: 'o1' }] }
    expect(can(ctx, 'createProject', { orgId: 'o1' })).toBe(true)
    expect(can(ctx, 'editProject', project)).toBe(true)
    expect(can(ctx, 'inviteCurators', project)).toBe(true)
    expect(can(ctx, 'deleteProject', project)).toBe(false)
    expect(can(ctx, 'manageMembers', { orgId: 'o1' })).toBe(false)
    // Another member's project in the same organisation is off limits.
    expect(can(ctx, 'viewProject', { projectId: 'p2', orgId: 'o1' })).toBe(false)
    // Membership is never mistaken for management by the original rule.
    expect(can(ctx, 'create', { orgId: 'o1' })).toBe(false)
  })

  it('lets a curator view and edit their project in any organisation, nothing more', () => {
    const ctx = { ...base, projectMemberships: [{ projectId: 'p1', orgId: 'o1', role: 'CURATOR' }] }
    expect(can(ctx, 'viewProject', project)).toBe(true)
    expect(can(ctx, 'editProject', project)).toBe(true)
    expect(can(ctx, 'deleteProject', project)).toBe(false)
    expect(can(ctx, 'inviteCurators', project)).toBe(false)
    expect(can(ctx, 'createProject', { orgId: 'o1' })).toBe(false)
  })

  it('judges a user with roles in two organisations per organisation', () => {
    const ctx = { ...base, memberOrganisations: ['o1'], managedOrganisations: ['o2'] }
    expect(can(ctx, 'deleteProject', { projectId: 'p2', orgId: 'o2' })).toBe(true)
    expect(can(ctx, 'deleteProject', { projectId: 'p1', orgId: 'o1' })).toBe(false)
    expect(can(ctx, 'manageMembers', { orgId: 'o1' })).toBe(false)
  })

  it('reads a context from an older Catalogue (no member fields) as having no member rights', () => {
    expect(can(base, 'createProject', { orgId: 'o1' })).toBe(false)
    expect(can(base, 'editProject', project)).toBe(false)
  })
})
