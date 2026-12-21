import { expect, type Browser, type BrowserContext, type Locator, type Page } from '@playwright/test'
import type { E2eEnv } from './env'

/**
 * One signed-in person: their own browser context (own IdP session), the Portal, the reference
 * tool, and the Catalogue/tool APIs called with the token their own pages obtained. Tokens stay in
 * memory; nothing is written to disk.
 */
export class Session {
  /** Only one person's window is open at a time (watchable when headed); the others are parked. */
  private static shown: Session | null = null
  page!: Page
  private context!: BrowserContext
  private catalogueToken: string | null = null
  private toolToken: string | null = null

  constructor(
    readonly name: string,
    private readonly username: string,
    private readonly password: string,
    private readonly env: E2eEnv,
  ) {}

  async open(browser: Browser): Promise<this> {
    this.context = await browser.newContext()
    this.context.on('request', (request) => {
      const auth = request.headers()['authorization']
      if (!auth?.startsWith('Bearer ')) return
      if (request.url().startsWith(this.env.E2E_CATALOGUE_URL)) this.catalogueToken = auth
      if (request.url().startsWith(this.env.E2E_TOOL_API_URL)) this.toolToken = auth
    })
    await this.show()
    await expect.poll(() => this.catalogueToken, { timeout: 60_000 }).not.toBeNull()
    return this
  }

  /** Bring this person's window up (closing the previous person's) and make sure they are signed in to the Portal. */
  async show(): Promise<void> {
    if (Session.shown !== this) {
      await Session.shown?.hide()
      Session.shown = this
    }
    if (this.page && !this.page.isClosed()) return
    this.page = await this.context.newPage()
    await this.page.goto(this.env.E2E_PORTAL_URL + '/')
    const start = this.page.getByRole('button', { name: 'Continue to sign in' })
    const dashboard = this.page.getByRole('link', { name: 'Dashboard' })
    const form = this.page.locator('#kc-form-login')
    await expect(start.or(dashboard).or(form)).toBeVisible({ timeout: 60_000 })
    if (await start.isVisible()) await this.signIn(start)
    else if (await form.isVisible()) await this.fillLogin()
    await expect(dashboard).toBeVisible({ timeout: 60_000 })
  }

  /** Close the window; the browser context (IdP session cookie) and the last tokens stay. */
  async hide(): Promise<void> {
    if (this.page && !this.page.isClosed()) await this.page.close()
    if (Session.shown === this) Session.shown = null
  }

  async close(): Promise<void> {
    await this.context?.close()
  }

  /**
   * Click a Sign-in button, then fill the IdP login form if it is shown (it is not while the
   * IdP session is still alive), then wait until the browser is back on the application.
   */
  private async signIn(button: Locator): Promise<void> {
    const left = this.page.waitForEvent('framenavigated', {
      predicate: (frame) => frame === this.page.mainFrame(),
      timeout: 30_000,
    })
    await button.click()
    await left
    const form = this.page.locator('#kc-form-login')
    const onIdp = () => new URL(this.page.url()).hostname.startsWith('idp.')
    await expect
      .poll(async () => (await form.isVisible().catch(() => false)) || (!onIdp() && this.page.url() !== 'about:blank'), {
        timeout: 60_000,
      })
      .toBe(true)
    if (await form.isVisible().catch(() => false)) await this.fillLogin()
    await this.page.waitForURL((url) => !url.hostname.startsWith('idp.'), { timeout: 60_000 })
  }

  private async fillLogin(): Promise<void> {
    await this.page.locator('#username').fill(this.username)
    await this.page.locator('#password').fill(this.password)
    await this.page.locator('#kc-login').click()
    await this.page.waitForURL((url) => !url.hostname.startsWith('idp.'), { timeout: 60_000 })
  }

  // ---------------------------------------------------------------- Portal

  /**
   * Open a Portal page inside the running SPA (Vue Router handles the history change), so the
   * in-memory session is kept, and wait until the page shows `ready`.
   */
  async portal(path: string, ready: (page: Page) => Locator): Promise<void> {
    await this.show()
    if (!this.page.url().startsWith(this.env.E2E_PORTAL_URL)) {
      await this.page.goto(this.env.E2E_PORTAL_URL + '/')
      await expect(this.page.getByRole('link', { name: 'Dashboard' })).toBeVisible({ timeout: 60_000 })
    }
    const go = (target: string) =>
      this.page.evaluate((to) => {
        window.history.pushState(window.history.state, '', to)
        window.dispatchEvent(new PopStateEvent('popstate', { state: window.history.state }))
      }, target)
    // Through the dashboard first: the Portal's project/organisation pages do not reload when only
    // the route parameters change (project → other project), so a direct hop would keep the old one.
    if (path !== '/') {
      await go('/')
      await expect(this.page.getByRole('heading', { name: 'Your projects' })).toBeVisible({ timeout: 60_000 })
    }
    await go(path)
    await expect(ready(this.page)).toBeVisible({ timeout: 60_000 })
  }

  /** Reload the current Portal page in the browser (a fresh SPA start), signing in again if asked. */
  async reloadPortal(ready: (page: Page) => Locator): Promise<void> {
    await this.show()
    await this.page.reload()
    const dashboard = this.page.getByRole('link', { name: 'Dashboard' })
    const form = this.page.locator('#kc-form-login')
    await expect(dashboard.or(form)).toBeVisible({ timeout: 60_000 })
    if (await form.isVisible()) await this.fillLogin()
    await expect(ready(this.page)).toBeVisible({ timeout: 60_000 })
  }

  /** Call the Catalogue as this person; on 401 refresh the token through the Portal once. */
  async catalogue(method: string, path: string, body?: unknown) {
    const url = this.env.E2E_CATALOGUE_URL + '/api/v1' + path
    let result = await call(this.catalogueToken, url, method, body)
    if (result.status === 401) {
      this.catalogueToken = null
      await this.portal('/', (page) => page.getByRole('heading', { name: 'Your projects' }))
      await expect.poll(() => this.catalogueToken, { timeout: 30_000 }).not.toBeNull()
      result = await call(this.catalogueToken, url, method, body)
    }
    return result
  }

  // ---------------------------------------------------------------- reference tool

  /**
   * Open a page of the reference tool. Its silent IdP check does not succeed locally, so it shows
   * "Sign in required"; one click on Sign in completes the login with the existing IdP session.
   */
  async tool(path: string, ready: (page: Page) => Locator): Promise<void> {
    await this.show()
    this.toolToken = null
    await this.page.goto(this.env.E2E_TOOL_URL + path)
    const signIn = this.page.getByRole('button', { name: 'Sign in' })
    await expect(signIn.or(ready(this.page))).toBeVisible({ timeout: 60_000 })
    if (await signIn.isVisible()) {
      await this.signIn(signIn)
    }
    await expect(ready(this.page)).toBeVisible({ timeout: 60_000 })
    await expect.poll(() => this.toolToken, { timeout: 30_000 }).not.toBeNull()
  }

  async toolApi(method: string, path: string, body?: unknown) {
    return call(this.toolToken, this.env.E2E_TOOL_API_URL + path, method, body)
  }
}

export async function call(token: string | null, url: string, method: string, body?: unknown) {
  const response = await fetch(url, {
    method,
    headers: { ...(token ? { Authorization: token } : {}), 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  let json: any = null
  try {
    json = await response.json()
  } catch {
    /* empty body */
  }
  return { status: response.status, json }
}

/** What a signed-out visitor sees of one project in the public Experience app. */
export async function publicView(browser: Browser, env: E2eEnv, projectId: string, title: string) {
  const context = await browser.newContext() // no cookies, no token
  const page = await context.newPage()
  try {
    await page.goto(env.E2E_EXPERIENCE_URL + '/')
    await expect(page.getByTestId('projects').or(page.getByTestId('no-projects'))).toBeVisible()
    const listed = (await page.getByTestId('projects').locator('li').allTextContents()).some((t) => t.includes(title))
    await page.goto(`${env.E2E_EXPERIENCE_URL}/projects/${projectId}`)
    const heading = page.getByTestId('project-title')
    await expect(heading.or(page.getByTestId('not-published'))).toBeVisible()
    const opens = (await heading.count()) > 0 && ((await heading.textContent()) ?? '').trim() === title
    const api = (await fetch(`${env.E2E_TOOL_API_URL}/public/projects/${projectId}`)).status
    return { listed, opens, api }
  } finally {
    await context.close()
  }
}
