# UNICHE Portal — CLAUDE.md

## What this is
A thin **Vue 3 SPA** and **public OIDC PKCE client** — no backend, no secrets. It authenticates
against the UNICHE IdP (Keycloak) and drives the **Catalogue REST API**, which is the only backend.
It also ships the **reusable identity/authorization adapter** (`src/platform/`) that every future
authoring tool reuses. One of three independent repos: `uniche-idp`, `uniche-catalogue`,
**uniche-portal** (this).

## Hard rules (don't break these)
- **No backend, no secrets in this repo.** It's a public PKCE client. Never introduce a server-side
  component or commit secrets.
- **Tokens live in memory only** — never `localStorage`/`sessionStorage`/cookies.
- **The Catalogue is the source of truth for authorization.** `can()` is a *client-side mirror* of
  the platform rule for UX gating only; every action is re-enforced server-side. Never treat a
  client `can()` result as the authority.
- **Organisation delete/edit are platform-admin-only** — gate on `authzStore.context?.platformAdmin`,
  NOT on a manager permission.
- **Roles** (from the Catalogue): Organisation Manager, Organisation Member, Project Curator, plus
  platform admin. Gate project and organisation UI on the `permissions` object the Catalogue returns
  with each project (`edit`, `delete`, `inviteCurators`) and organisation (`createProject`,
  `manageMembers`), falling back to `can(ctx, action, ref)` with the named actions in
  `platform/authz/types.ts` (`editProject`, `deleteProject`, `inviteCurators`, `createProject`,
  `manageMembers`). A member can create projects and edit/invite on the ones they created but never
  delete; a curator edits their project; only managers/admins manage people. A project's slug/tool
  are immutable — the edit form shows the slug read-only.
- **The organisation member directory is managers/admins only.** Whether members may see it is an
  open product decision — do not show it to members as a side effect.
- **Never treat `memberOrganisations` as management**: `managedOrganisations` alone means "manager".
- **Bearer audience is `uniche-platform`** — tokens are sent to the Catalogue with this audience.
- **Keep `src/platform/` free of Vue-specific imports.** It's reused by other tools; no `vue`,
  no Pinia, no router inside the adapter.
- **Version pinning is deliberate.** Exact versions in `package.json`, `package-lock.json`
  committed, CI uses `npm ci`, Docker images pinned by tag **and** `@sha256`. No `latest`, no
  version ranges.

## Layout
- `src/platform/auth/` — wraps `keycloak-js`: PKCE login/logout, in-memory token store, silent
  refresh, token accessor for the axios bearer interceptor.
- `src/platform/authz/` — `can(ctx, action, ref)` (action-aware platform rule, unit-tested) and
  `AuthorizationCache` (short-TTL + ETag revalidation over `GET /me/authorization`).
- `src/api/catalogue.ts` — axios client + bearer interceptor; all Catalogue calls go through here.
- `src/stores/` — Pinia: `auth.ts` (session) and `authz.ts` (authorization context).
- `src/views/` — pages (Dashboard, Organisations, OrganisationDetail, ProjectDetail,
  CreateOrganisation, CreateProject, Invitations, AcceptInvitation, Login).
- `src/router/index.ts` — routes + guards (preserves invitation token through IdP login).
- `src/components/ui/` — shadcn-vue-style components built on reka-ui; **source is committed**, not
  a runtime dep. Add more via the shadcn-vue CLI; match existing conventions. `ui/dialog/ConfirmDialog.vue`
  is the reusable confirm dialog — route every destructive action through it (`v-model:open`,
  `@confirm`).
- `src/lib/useAuthedImage.ts` — composable that fetches a bearer-authed image as a blob and exposes
  an object-URL ref. **Use this for any authed image** — a plain `<img src="/…/image">` can't send
  the in-memory token. Call its `reload()` after an upload/remove. For list/grid thumbnails use the
  `ui/image/AuthedImage.vue` wrapper component (it calls the composable per item).
- `src/config.ts` — reads runtime config injected into `/config.js` at container start.

## Commands
```bash
npm install
npm run dev        # Vite dev server, HMR, on FRONTEND_PORT from .env (strictPort, 127.0.0.1)
npm run build      # vue-tsc type-check (--noEmit) then vite build
npm run test       # Vitest: can() rule + cache TTL/ETag
npm run test:watch
npm run test:e2e   # Playwright roles e2e against a LOCAL stack; see e2e/README.md (needs .env.e2e.local)
```
Local dev URL: **http://uniche-portal.localhost:&lt;FRONTEND_PORT&gt;** (use the `*.localhost` host, not
bare `localhost`, so issuer + CORS origins match). Never hard-code a port in code: the dev port is
`FRONTEND_PORT` in `.env` (Vite fails if it is missing), the container port is `PORTAL_PORT`. Dev users: `admin@uniche.test`/`admin`,
`curator@uniche.test`/`curator`. Requires `uniche-idp` and `uniche-catalogue` running first
(`docker network create uniche` once per host).

## Runtime config
Browser-facing values (`IDP_URL`, `CATALOGUE_URL`, `REALM`, `CLIENT_ID`, `AUDIENCE`, and the
authoring-tool addresses `TOOL_URL_<SLUG>` → `TOOL_URLS`) are injected
into `/config.js` at container start, so the **same image** works across environments without a
rebuild. In dev, the Vite server serves `/config.js` from the same `.env` variables
(`src/lib/devServerConfig.ts`); there is no committed `public/config.js`. `IDP_URL` must equal the issuer the Catalogue validates against. See `.env.example` and
`DEPLOYMENT.md`.

## Tech
Vue 3.5 + TS, Vite 6, Vue Router 4.5, Pinia 2.3, keycloak-js 26.1, axios 1.7, Tailwind 3.4,
reka-ui. Node `>=22.13.0 <23`.
