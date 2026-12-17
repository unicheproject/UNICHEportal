# UNICHE Platform Portal

A thin **Vue 3 SPA** (public OIDC client, no backend) that authenticates against the UNICHE IdP and
exercises the Org & Project Catalogue API end to end. It also ships the **reusable
identity/authorization adapter** (`src/platform/`) that every authoring tool will reuse (FS-IAM-04).

> One of three independent repos: `uniche-idp`, `uniche-catalogue`, **uniche-portal** (this).

This pass implements **Phases 0–5**: PKCE login, the reusable adapter, the Dashboard, browsing
organisations & projects, creating them (actions gated by the adapter's `can()`), and accepting a
project invitation. Polish + Playwright e2e + prod-image hardening (Phase 6) is the remaining work.

## Architecture

```
Browser ── Vue SPA (public PKCE client) ──► UNICHE IdP   (login, in-memory tokens, silent refresh)
                         └── Bearer (aud: uniche-platform) ──► Catalogue REST (the only backend)
```

No Portal backend. Tokens are held in memory (never localStorage). The Catalogue resolves
authorization; the adapter caches `GET /me/authorization` (short TTL + ETag) and evaluates the same
platform rule locally via `can()`.

## Run order (local dev)

```bash
docker network create uniche                                   # once per host
# 1) start uniche-idp     (its repo)
# 2) start uniche-catalogue (its repo)
# 3) this repo:
cp .env.example .env               # then adjust URLs, ports and TOOL_URL_* for your machine
npm install
npm run dev        # Vite + HMR on FRONTEND_PORT; serves /config.js from .env
```

Vite refuses to start without `FRONTEND_PORT`, rather than fall back to a port nobody allowed.
Each Portal origin must be allowed in Keycloak (client `portal-web`: redirect URIs and web origins;
realm `uniche`: the CSP `frame-ancestors` header, for the silent-SSO iframe) and in the Catalogue's
`CORS_ALLOWED_ORIGINS`. See `.env.example`.

Open the app at **http://uniche-portal.localhost:&lt;FRONTEND_PORT&gt;** and sign in as `admin@uniche.test` / `admin`
(or `curator@uniche.test` / `curator`). The Dashboard shows the profile and the authorization
context resolved by the Catalogue: admin → `platform admin: yes`; curator → no orgs/memberships
(authenticated ≠ authorized). The **Organisations** tab lists the orgs you can reach and their
projects; as a platform admin you can create an organisation, and as a manager-of-org (or admin) the
**New project** button appears — both buttons are gated client-side by `can()` and re-enforced by
the Catalogue.

**Invitations.** The header has a profile button (account details + sign out) and an
**Invitations** tab. That page has two sections: *Sent to you* (invitations addressed to your
email, accepted in-app with one click) and *Issued by you* (invitations you've sent, with status).
Accepting invalidates and re-fetches `/me/authorization` so the new membership appears immediately
(platform-wide propagation).

**Managing organisation managers.** On an organisation page, managers of that org (and admins) get
a **Managers** section: assign an existing user as a manager by email (no invitation — the person
must have signed in once) and remove managers. An admin can do this for any organisation; a manager
only for their own. The last manager of an org cannot be removed. (Project curators are still added
via invitations — this is org-level management.)

**Issuing invitations.** Open a project (Organisations → an org → a project). Managers of the org
(and admins) get an **Invite a curator** form there, plus the list of that project's invitations.
Because SMTP isn't wired up yet, issuing shows the accept link to copy and share manually.

You can also accept via that link directly: `/invitations/accept?token=<token>`. If you open it
signed out, the router preserves the token through the IdP login and lands you back on the accept
page.

> **Why `*.localhost`?** Browsers resolve any `*.localhost` name to loopback automatically (RFC 6761),
> so no hosts-file edit is needed — important on Windows/WSL where the browser cannot resolve
> `host.docker.internal`. The IdP issuer is pinned to `uniche-idp.localhost` and the Catalogue
> remaps it to the host gateway inside its container, keeping `iss` identical on both sides.
> Use the `uniche-portal.localhost` / `uniche-idp.localhost` / `uniche-catalogue.localhost` URLs
> (not bare `localhost`) so the issuer and CORS origins match.

### All-in-one container

```bash
cp .env.example .env
docker compose up -d --build      # serves the built SPA on http://uniche-portal.localhost:<PORTAL_PORT>
```

Changes to `src/` reach the container only through `--build`; for day-to-day work use `npm run dev`.

Runtime config (`IDP_URL`, `CATALOGUE_URL`, realm, client id, audience, tool addresses `TOOL_URL_*`) is injected into `/config.js`
at container start, so the **same image** works across environments without a rebuild.
`IDP_URL` must equal the issuer the Catalogue validates against.

**Editing.** Each page has an inline edit form to **rename** the entity: an admin renames an
organisation; a manager-of-org (or admin) renames a project. The slug (and a project's tool) are
fixed and shown read-only. Edit permission mirrors create permission in each case.

Organisation and project **lists show the branding image** (a small thumbnail) when one is set,
fetched as an authenticated blob via the shared `AuthedImage` component.

**Deleting & restoring.** A project page's *Settings* section lets a manager-of-org (or admin)
**delete the project**; an organisation page lets a **platform admin delete the organisation** (only
once it has no projects — the button is otherwise disabled). Deletes are **soft**: the record is
hidden but recoverable. Every delete goes through a confirmation dialog (`ConfirmDialog`). Admins
restore from the **Deleted projects** section on an org page and the **Show deleted** toggle on the
organisations list.

**Branding images.** Organisations and projects can carry an optional image (set on the create form
or from the page's *Settings*). Tokens live in memory, so images are fetched as authenticated blobs
and shown via object URLs (`src/lib/useAuthedImage.ts`), not a bare `<img src>`.

## The reusable adapter (`src/platform/`)

- **`auth/`** — wraps `keycloak-js`: PKCE login/logout, in-memory token store, silent refresh,
  and a token accessor used by the axios bearer interceptor (`src/api/catalogue.ts`).
- **`authz/`** — `can(ctx, action, ref)` (the platform rule, pure & unit-tested) and
  `AuthorizationCache` (short-TTL + ETag revalidation over `GET /me/authorization`).

Kept free of Vue-specific imports so authoring tools can reuse it directly.

## Tests

```bash
npm run test     # Vitest: can() rule (admin/manager/member/deny) + the TTL/ETag cache
```

## Tech & pinning

Vue 3.5 + TS, Vite 6, Vue Router 4.5, Pinia 2.3, keycloak-js 26.1, axios 1.7; UI = shadcn-vue-style
components (built on reka-ui) + Tailwind 3.4. Exact versions in `package.json`; `package-lock.json`
committed; `engines.node` set; CI uses `npm ci`. Docker images pinned by tag **and** `@sha256` digest.
No `latest`; no tokens in web storage; no realm definition in this repo.

UI components under `src/components/ui/` follow shadcn-vue conventions (component source committed,
not a runtime dependency); add more with the shadcn-vue CLI.
