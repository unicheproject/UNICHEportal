import { expect, test, type Page } from '@playwright/test'
import { loadE2eEnv } from './env'
import { publicView, Session } from './support'

/**
 * Roles & permissions, row by row of `permission matrix.xlsx` (MA = Organisation Manager,
 * ME = Organisation Member, CU = Project Curator), against a LOCAL stack: Catalogue, Portal and
 * the reference tool (pointed at the same local Catalogue). Every run creates its own organisation
 * and projects, so runs do not depend on each other; the data is soft-deleted at the end unless
 * E2E_KEEP_DATA=1.
 *
 * Each matrix row is a test.step. Checks are soft, so one failing row does not hide the others;
 * the run fails if any check failed. UI checks drive the real pages; "server" checks call the API
 * with the person's own token, because the UI is only a mirror and the server must refuse too.
 *
 * Publication exists only in the reference tool (never in the Catalogue or Portal), so the three
 * publish rows are checked there.
 */

const env = loadE2eEnv()
const run = Date.now().toString(36).slice(-6)
const REFUSED = [403, 404] // refused either as forbidden or as invisible
const soft = expect.soft

test.beforeAll(() => {
  const host = new URL(env.E2E_CATALOGUE_URL).hostname
  if (!['localhost', '127.0.0.1'].includes(host)) {
    throw new Error(`e2e: E2E_CATALOGUE_URL must be the LOCAL Catalogue, got ${env.E2E_CATALOGUE_URL}`)
  }
})

test('permission matrix (MA / ME / CU)', async ({ browser }) => {
  test.setTimeout(20 * 60_000)

  const admin = new Session('admin', env.E2E_ADMIN_USER, env.E2E_ADMIN_PASSWORD, env)
  const manager = new Session('manager', env.E2E_MANAGER_USER, env.E2E_MANAGER_PASSWORD, env)
  const member = new Session('member', env.E2E_MEMBER_USER, env.E2E_MEMBER_PASSWORD, env)
  const curator = new Session('curator', env.E2E_CURATOR_USER, env.E2E_CURATOR_PASSWORD, env)

  const orgName = `E2E Roles ${run}`
  let orgId = ''
  const pMa = { id: '', name: `MA project ${run}` } // created by the manager
  const pMe = { id: '', name: `ME project ${run}` } // created by the member; the curator joins it
  let otherOrgId = '' // a second organisation, for the curator's cross-organisation view (row 14)
  const pOther = { id: '', name: `Other org project ${run}` }
  const cleanup: string[] = []

  // ---------------------------------------------------------------- helpers (Portal UI)

  const orgPage = (s: Session) => s.portal(`/orgs/${orgId}`, (p) => p.getByRole('heading', { name: orgName, level: 1 }))
  const projectPage = (s: Session, project: { id: string; name: string }) =>
    s.portal(`/orgs/${orgId}/projects/${project.id}`, (p) =>
      p.getByRole('heading', { name: project.name, level: 1 }).or(p.getByRole('heading', { name: "This project isn't available to you" })),
    )
  const tab = (page: Page, name: string) => page.getByRole('tab', { name })

  /** Create an invitation through a Portal invite form and return its token, read from the shown link. */
  async function inviteThroughUi(page: Page, emailField: string, email: string, role?: 'MEMBER' | 'MANAGER') {
    await page.locator(`#${emailField}`).fill(email)
    if (role) await page.locator('#org-invite-role').selectOption(role)
    await page.getByRole('button', { name: 'Create invitation' }).click()
    const link = page.locator('code').filter({ hasText: '/invitations/accept?token=' }).last()
    await expect(link).toBeVisible()
    return new URL((await link.textContent())!.trim()).searchParams.get('token')!
  }

  async function acceptThroughUi(s: Session, token: string) {
    await s.portal(`/invitations/accept?token=${encodeURIComponent(token)}`, (p) =>
      p.getByRole('button', { name: 'Accept invitation' }),
    )
    await s.page.getByRole('button', { name: 'Accept invitation' }).click()
    await expect(s.page.getByRole('heading', { name: /^You've joined / })).toBeVisible()
  }

  async function createProjectThroughUi(s: Session, project: { id: string; name: string }) {
    await orgPage(s)
    await s.page.getByRole('button', { name: 'New project' }).click()
    await s.page.locator('#project-name').fill(project.name)
    await s.page.locator('#project-tool').selectOption(env.E2E_TOOL_SLUG)
    await s.page.locator('#project-slug').fill(project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'))
    await s.page.getByRole('button', { name: 'Create project' }).click()
    await s.page.waitForURL(/\/projects\/[0-9a-f-]{36}$/)
    project.id = s.page.url().split('/').pop()!
    await expect(s.page.getByRole('heading', { name: project.name, level: 1 })).toBeVisible()
  }

  async function renameThroughUi(s: Session, project: { id: string; name: string }, newName: string) {
    await projectPage(s, project)
    await tab(s.page, 'Settings').click()
    await s.page.locator('#edit-project-name').fill(newName)
    await s.page.getByRole('button', { name: 'Save changes' }).click()
    await expect(s.page.getByRole('heading', { name: newName, level: 1 })).toBeVisible()
    project.name = newName
  }

  const confirm = (page: Page, label: string) => page.getByRole('alertdialog').getByRole('button', { name: label }).click()

  // ---------------------------------------------------------------- helpers (reference tool UI)

  const toolProject = (s: Session, project: { id: string }) =>
    s.tool(`/projects/${project.id}`, (p) => p.getByTestId('project-title'))
  const toolPublish = (s: Session, project: { id: string }, published: boolean) =>
    s.toolApi('PUT', `/projects/${project.id}/publication`, { published })

  async function toolEditsDescription(s: Session, project: { id: string }, text: string) {
    await s.page.getByTestId('description-input').fill(text)
    await s.page.getByTestId('description-save').click()
    await expect(s.page.getByTestId('description-saved')).toBeVisible()
    return (await s.toolApi('GET', `/projects/${project.id}`)).json?.description
  }

  try {
    // ============================================================ sign-in and setup
    await test.step('setup: all four accounts sign in to the Portal', async () => {
      for (const s of [admin, manager, member, curator]) await s.open(browser)
      expect((await admin.catalogue('GET', '/me/authorization')).json.platformAdmin).toBe(true)
      for (const s of [manager, member, curator]) {
        expect((await s.catalogue('GET', '/me/authorization')).json.platformAdmin, `${s.name} must not be a platform admin`).toBe(false)
      }
    })

    await test.step('setup: admin creates the organisation and appoints org_manager directly (Portal UI)', async () => {
      const created = await admin.catalogue('POST', '/organisations', { name: orgName, slug: `e2e-roles-${run}` })
      expect(created.status).toBe(201)
      orgId = created.json.id
      await orgPage(admin)
      await tab(admin.page, 'Members').click()
      await admin.page.locator('#manager-email').fill(env.E2E_MANAGER_USER)
      await admin.page.getByRole('button', { name: 'Add manager' }).click()
      const row = admin.page.getByRole('listitem').filter({ hasText: env.E2E_MANAGER_USER })
      await expect(row.getByText('Manager', { exact: true })).toBeVisible()
      const auth = (await manager.catalogue('GET', '/me/authorization')).json
      expect(auth.managedOrganisations).toContain(orgId)
    })

    // ============================================================ invitations to the organisation
    await test.step('row 2 — MA can invite new MEs by email (Portal UI; member accepts)', async () => {
      await orgPage(manager)
      await tab(manager.page, 'Members').click()
      const token = await inviteThroughUi(manager.page, 'org-invite-email', env.E2E_MEMBER_USER, 'MEMBER')
      await acceptThroughUi(member, token)
      const auth = (await member.catalogue('GET', '/me/authorization')).json
      soft(auth.memberOrganisations, 'org_member is a Member').toContain(orgId)
      soft(auth.managedOrganisations, 'org_member is not a Manager').not.toContain(orgId)
    })

    await test.step('row 1 — MA can invite new MAs by email (Portal UI; admin accepts as Manager)', async () => {
      await orgPage(manager)
      await tab(manager.page, 'Members').click()
      const token = await inviteThroughUi(manager.page, 'org-invite-email', env.E2E_ADMIN_USER, 'MANAGER')
      await acceptThroughUi(admin, token)
      const members = (await manager.catalogue('GET', `/organisations/${orgId}/members`)).json as { email: string; role: string }[]
      soft(members.find((m) => m.email === env.E2E_ADMIN_USER)?.role, 'invited person is now a Manager').toBe('MANAGER')
    })

    await test.step('rows 1–2 — MA can cancel an invitation, which then cannot be used', async () => {
      await orgPage(manager)
      await tab(manager.page, 'Members').click()
      const token = await inviteThroughUi(manager.page, 'org-invite-email', env.E2E_CURATOR_USER, 'MEMBER')
      const row = manager.page.getByRole('listitem').filter({ hasText: env.E2E_CURATOR_USER }).filter({ hasText: 'Member ·' })
      await row.getByRole('button', { name: 'Cancel' }).first().click()
      await confirm(manager.page, 'Cancel invitation')
      await expect(row.getByRole('button', { name: 'Cancel' })).toHaveCount(0)
      soft((await curator.catalogue('POST', '/invitations/accept', { token })).status, 'a cancelled invitation is refused').toBeGreaterThanOrEqual(400)
    })

    await test.step('rows 1–2 — ME and CU cannot invite MAs or MEs (no Members tab; server refuses)', async () => {
      await orgPage(member)
      soft(await tab(member.page, 'Members').count(), 'member sees no Members tab (directory decision pending)').toBe(0)
      for (const role of ['MANAGER', 'MEMBER']) {
        soft((await member.catalogue('POST', `/organisations/${orgId}/invitations`, { email: `x-${run}@example.org`, role })).status, `ME invites ${role}`).toBe(403)
        soft(REFUSED, `CU invites ${role}`).toContain((await curator.catalogue('POST', `/organisations/${orgId}/invitations`, { email: `x-${run}@example.org`, role })).status)
      }
      soft((await member.catalogue('GET', `/organisations/${orgId}/members`)).status, 'ME reads the member directory').toBe(403)
    })

    // ============================================================ creating projects
    await test.step('row 7 — MA and ME can create projects in their organisation (Portal UI)', async () => {
      await createProjectThroughUi(manager, pMa)
      await createProjectThroughUi(member, pMe)
      cleanup.push(pMa.id, pMe.id)
      const memberId = (await admin.catalogue('GET', `/organisations/${orgId}/members`)).json.find((m: any) => m.email === env.E2E_MEMBER_USER)?.userId
      soft((await member.catalogue('GET', `/projects/${pMe.id}`)).json.createdBy, 'the Catalogue records the member as creator').toBe(memberId)
    })

    await test.step('row 7 — CU cannot create projects (server refuses)', async () => {
      const r = await curator.catalogue('POST', `/organisations/${orgId}/projects`, { name: 'nope', slug: `nope-${run}`, toolSlug: env.E2E_TOOL_SLUG })
      soft(REFUSED, 'CU creates a project').toContain(r.status)
    })

    // ============================================================ curator invitations
    await test.step('row 13 — ME can invite a CU to a project they created (Portal UI; curator accepts)', async () => {
      await projectPage(member, pMe)
      await tab(member.page, 'Invitations').click()
      const token = await inviteThroughUi(member.page, 'invite-email', env.E2E_CURATOR_USER)
      await acceptThroughUi(curator, token)
      const auth = (await curator.catalogue('GET', '/me/authorization')).json
      soft(auth.projectMemberships.map((m: any) => m.projectId), 'curator is Curator of the project').toContain(pMe.id)
      soft([...auth.managedOrganisations, ...auth.memberOrganisations], 'curator has no role in the organisation').not.toContain(orgId)
    })

    await test.step('row 3 — MA can invite a CU to any project of the organisation (Portal UI, project they did not create)', async () => {
      await projectPage(manager, pMe)
      await tab(manager.page, 'Invitations').click()
      await inviteThroughUi(manager.page, 'invite-email', `cu-${run}@example.org`)
      const row = manager.page.getByRole('listitem').filter({ hasText: `cu-${run}@example.org` })
      await soft(row.getByText('Pending', { exact: false })).toBeVisible()
      await row.getByRole('button', { name: 'Cancel' }).click()
      await confirm(manager.page, 'Cancel invitation')
    })

    await test.step('row 13 — MA can invite a CU to a project they created (server)', async () => {
      const r = await manager.catalogue('POST', `/projects/${pMa.id}/invitations`, { email: `cu2-${run}@example.org` })
      soft(r.status).toBe(201)
    })

    await test.step('rows 3/13 — ME cannot invite to projects they did not create; CU cannot invite (UI and server)', async () => {
      soft(REFUSED, 'ME invites to the MA project').toContain((await member.catalogue('POST', `/projects/${pMa.id}/invitations`, { email: `x-${run}@example.org` })).status)
      await projectPage(curator, pMe)
      soft(await tab(curator.page, 'Invitations').count(), 'curator sees no Invitations tab').toBe(0)
      soft((await curator.catalogue('POST', `/projects/${pMe.id}/invitations`, { email: `x-${run}@example.org` })).status, 'CU invites').toBe(403)
    })

    // ============================================================ viewing projects
    await test.step('row 4 — MA can view all projects of the organisation (Portal UI)', async () => {
      await orgPage(manager)
      await soft(manager.page.getByRole('link', { name: pMe.name })).toBeVisible()
      await soft(manager.page.getByRole('link', { name: pMa.name })).toBeVisible()
      await projectPage(manager, pMe)
      await soft(manager.page.getByRole('heading', { name: pMe.name, level: 1 })).toBeVisible()
    })

    await test.step('row 9 — MA and ME can view the projects they created (Portal UI)', async () => {
      await projectPage(manager, pMa)
      await soft(manager.page.getByRole('heading', { name: pMa.name, level: 1 })).toBeVisible()
      await orgPage(member)
      await soft(member.page.getByRole('link', { name: pMe.name })).toBeVisible()
      await projectPage(member, pMe)
      await soft(member.page.getByRole('heading', { name: pMe.name, level: 1 })).toBeVisible()
    })

    await test.step('row 4 — ME cannot view projects they did not create (UI and server)', async () => {
      await orgPage(member)
      soft(await member.page.getByRole('link', { name: pMa.name }).count(), 'MA project not listed for the member').toBe(0)
      await projectPage(member, pMa)
      await soft(member.page.getByRole('heading', { name: "This project isn't available to you" })).toBeVisible()
      soft((await member.catalogue('GET', `/projects/${pMa.id}`)).status).toBe(404)
    })

    await test.step('row 14 — CU can view the projects they curate, in organisations they do not belong to (Portal UI)', async () => {
      // A second, test-owned organisation with a project the same curator is invited to.
      const otherOrg = await admin.catalogue('POST', '/organisations', { name: `E2E Other ${run}`, slug: `e2e-other-${run}` })
      expect(otherOrg.status).toBe(201)
      otherOrgId = otherOrg.json.id
      const created = await admin.catalogue('POST', `/organisations/${otherOrgId}/projects`, { name: pOther.name, slug: `other-${run}`, toolSlug: env.E2E_TOOL_SLUG })
      expect(created.status).toBe(201)
      pOther.id = created.json.id
      cleanup.push(pOther.id)
      const invitation = await admin.catalogue('POST', `/projects/${pOther.id}/invitations`, { email: env.E2E_CURATOR_USER })
      expect(invitation.status).toBe(201)
      await acceptThroughUi(curator, invitation.json.token)
      const auth = (await curator.catalogue('GET', '/me/authorization')).json
      const orgRoles = [...auth.managedOrganisations, ...auth.memberOrganisations]
      soft(orgRoles, 'curator has no role in the first organisation').not.toContain(orgId)
      soft(orgRoles, 'curator has no role in the second organisation').not.toContain(otherOrgId)

      // Both curated projects, from two organisations, are on the Dashboard.
      const yourProjects = (p: Page) => p.getByRole('heading', { name: 'Your projects' })
      await curator.portal('/', yourProjects)
      await soft(curator.page.getByRole('link', { name: pMe.name }), 'dashboard lists the project of the first organisation').toBeVisible()
      await soft(curator.page.getByRole('link', { name: pOther.name }), 'dashboard lists the project of the second organisation').toBeVisible()
      await soft(curator.page.getByText('Your projects could not be loaded'), 'no error state').toHaveCount(0)

      // One of them is soft-deleted; after a reload it disappears and the other still opens from the list.
      soft((await admin.catalogue('DELETE', `/projects/${pOther.id}`)).status, 'admin soft-deletes the second project').toBe(204)
      await curator.reloadPortal(yourProjects)
      await soft(curator.page.getByRole('link', { name: pMe.name }), 'remaining project still listed after the delete').toBeVisible()
      await soft(curator.page.getByRole('link', { name: pOther.name }), 'deleted project no longer listed').toHaveCount(0)
      await soft(curator.page.getByText('Your projects could not be loaded'), 'no error state after the delete').toHaveCount(0)
      await curator.page.getByRole('link', { name: pMe.name }).click()
      await soft(curator.page.getByRole('heading', { name: pMe.name, level: 1 }), 'remaining project opens from the list').toBeVisible()

      await projectPage(curator, pMe)
      await soft(curator.page.getByRole('heading', { name: pMe.name, level: 1 })).toBeVisible()
      await projectPage(curator, pMa)
      await soft(curator.page.getByRole('heading', { name: "This project isn't available to you" }), 'other projects stay hidden').toBeVisible()
      soft((await curator.catalogue('GET', `/projects/${pMa.id}`)).status).toBe(404)
    })

    // ============================================================ editing projects
    await test.step('row 10 — MA and ME can edit the projects they created (rename, Portal UI)', async () => {
      await renameThroughUi(manager, pMa, `MA project ${run} (renamed by MA)`)
      await renameThroughUi(member, pMe, `ME project ${run} (renamed by ME)`)
    })

    await test.step('row 5 — MA can edit any project of the organisation (rename, Portal UI)', async () => {
      await renameThroughUi(manager, pMe, `ME project ${run} (renamed by MA)`)
    })

    await test.step('row 15 — CU can edit the project they curate (rename, Portal UI)', async () => {
      await renameThroughUi(curator, pMe, `ME project ${run} (renamed by CU)`)
    })

    await test.step('row 5 — ME cannot edit projects they did not create (server)', async () => {
      soft(REFUSED).toContain((await member.catalogue('PUT', `/projects/${pMa.id}`, { name: 'hijack' })).status)
    })

    // ============================================================ deleting projects
    await test.step('rows 6/11 — ME and CU cannot delete (no Delete control; server refuses)', async () => {
      for (const s of [member, curator]) {
        await projectPage(s, pMe)
        await tab(s.page, 'Settings').click()
        soft(await s.page.getByRole('button', { name: 'Delete project' }).count(), `${s.name} sees no Delete project`).toBe(0)
        soft((await s.catalogue('DELETE', `/projects/${pMe.id}`)).status, `${s.name} deletes`).toBe(403)
      }
    })

    await test.step('row 6 — MA can delete any project of the organisation (Portal UI, project created by the member)', async () => {
      const doomed = { id: '', name: `ME doomed ${run}` }
      await createProjectThroughUi(member, doomed)
      await projectPage(manager, doomed)
      await tab(manager.page, 'Settings').click()
      await manager.page.getByRole('button', { name: 'Delete project' }).click()
      await confirm(manager.page, 'Delete project')
      await manager.page.waitForURL((url) => !url.pathname.includes(doomed.id))
      soft((await member.catalogue('GET', `/projects/${doomed.id}`)).status, 'deleted project is gone').toBe(404)
    })

    await test.step('row 11 — MA can delete projects they created (server)', async () => {
      const r = await manager.catalogue('POST', `/organisations/${orgId}/projects`, { name: `MA doomed ${run}`, slug: `ma-doomed-${run}`, toolSlug: env.E2E_TOOL_SLUG })
      soft(r.status).toBe(201)
      soft((await manager.catalogue('DELETE', `/projects/${r.json.id}`)).status).toBe(204)
    })

    // ============================================================ the reference tool: content edit and publication
    await test.step('precondition — the reference tool uses this local Catalogue', async () => {
      await toolProject(manager, pMa)
      const org = await manager.toolApi('GET', `/organisations/${orgId}`)
      expect(org.status, 'the tool backend must be pointed at the local Catalogue').toBe(200)
    })

    await test.step('rows 10/15 — ME and CU edit tool content; rows 8/12/16 — they have no Publish (tool UI and server)', async () => {
      for (const s of [member, curator]) {
        await toolProject(s, pMe)
        await soft(s.page.getByTestId('title-edit'), `${s.name} can rename in the tool`).toBeVisible()
        soft(await s.page.getByTestId('publication-toggle').count(), `${s.name} has no Publish control`).toBe(0)
        soft(await toolEditsDescription(s, pMe, `Edited by ${s.name} ${run}.`), `${s.name} edits the content`).toBe(`Edited by ${s.name} ${run}.`)
        soft((await toolPublish(s, pMe, true)).status, `${s.name} publishes`).toBe(403)
      }
    })

    await test.step('row 8 — MA can publish any project of the organisation (tool UI; public Experience shows it)', async () => {
      await toolProject(manager, pMe)
      await expect(manager.page.getByTestId('publication-state')).toHaveText('Not published')
      await manager.page.getByTestId('publication-toggle').click()
      await expect(manager.page.getByTestId('publication-state')).toHaveText('Published')
      const seen = await publicView(browser, env, pMe.id, pMe.name)
      soft(seen, 'signed-out visitor: listed, opens, public API 200').toEqual({ listed: true, opens: true, api: 200 })
    })

    await test.step('rows 8/16 — while published, ME and CU cannot unpublish (tool UI and server)', async () => {
      for (const s of [member, curator]) {
        await toolProject(s, pMe)
        await soft(s.page.getByTestId('publication-state')).toHaveText('Published')
        soft(await s.page.getByTestId('publication-toggle').count(), `${s.name} has no Unpublish control`).toBe(0)
        soft((await toolPublish(s, pMe, false)).status, `${s.name} unpublishes`).toBe(403)
      }
    })

    await test.step('row 8 — MA can unpublish (tool UI; public Experience no longer shows it)', async () => {
      await toolProject(manager, pMe)
      await manager.page.getByTestId('publication-toggle').click()
      await expect(manager.page.getByTestId('publication-state')).toHaveText('Not published')
      soft(await publicView(browser, env, pMe.id, pMe.name), 'signed-out visitor: not listed, does not open, 404').toEqual({ listed: false, opens: false, api: 404 })
    })

    await test.step('row 12 — MA can publish a project they created (tool server), then unpublish', async () => {
      await toolProject(manager, pMa)
      soft((await toolPublish(manager, pMa, true)).status).toBe(200)
      soft((await fetch(`${env.E2E_TOOL_API_URL}/public/projects/${pMa.id}`)).status, 'public while published').toBe(200)
      soft((await toolPublish(manager, pMa, false)).status).toBe(200)
      soft((await fetch(`${env.E2E_TOOL_API_URL}/public/projects/${pMa.id}`)).status, 'gone after unpublish').toBe(404)
    })
  } finally {
    await test.step('cleanup: everything left unpublished; test data soft-deleted', async () => {
      if (process.env.E2E_KEEP_DATA === '1' || !orgId) return
      for (const id of cleanup) await admin.catalogue('DELETE', `/projects/${id}`).catch(() => undefined)
      for (const id of [orgId, otherOrgId].filter(Boolean)) {
        await admin.catalogue('DELETE', `/organisations/${id}`).catch(() => undefined)
      }
    })
    for (const s of [admin, manager, member, curator]) await s.close()
  }
})
