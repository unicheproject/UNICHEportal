# Deploying the UNICHE Portal to a staging VM

A static Vue SPA served by nginx inside the container — a public PKCE OIDC client with **no backend**
and **no secrets**. It runs from this repo's `docker compose`, **behind your external nginx** (which
terminates TLS). The container's own nginx handles SPA history-fallback and serves a runtime
`/config.js`; your proxy just forwards to it.

Replace the example hosts with your real DNS names.

---

## 0. Prerequisites

- Docker Engine + Compose v2; `docker network create uniche` (compose declares it `external`).
- DNS + TLS at nginx for the Portal host.
- The IdP and Catalogue must already be deployed.

---

## 1. Configuration to change from dev → staging — `.env`

Copy `.env.example`, then set. These are all **browser-facing URLs/ids** (no secrets); they are
injected into `/config.js` at container start, so the same image works in any environment.

```dotenv
# Bind the published port to loopback so only nginx (same VM) reaches it.
PORTAL_PORT=127.0.0.1:8082

# IdP issuer BASE (no /realms/...). Must match the host the Catalogue validates against.
IDP_URL=https://idp.uniche-staging.example.org
REALM=uniche
CLIENT_ID=portal-web
AUDIENCE=uniche-platform

# Catalogue base URL as the BROWSER reaches it (public).
CATALOGUE_URL=https://api.uniche-staging.example.org

# Authoring-tool web addresses (one per tool slug; empty = no "Open <tool>" button).
# The Portal owns these, not the Catalogue. Validated in the browser on load: https only.
TOOL_URL_IGUIDE=https://iguide.uniche-staging.example.org
TOOL_URL_MUSEOTEKBOX=https://museotekbox.uniche-staging.example.org
```

No `docker-compose.override.yml` is needed — every staging value is read from `.env`.

---

## 2. The IdP realm must allow this origin (one-time)

The `portal-web` client in the realm ships with `localhost`-only redirect URIs / web origins, and
the realm's CSP `frame-ancestors` lists only dev origins (used by the silent-SSO iframe). Add the
staging Portal URL to **both**, via the IdP admin console — see `uniche-idp/DEPLOYMENT.md` §5 for how
to apply realm changes **without wiping users**:

- `portal-web` → Valid redirect URIs: `https://uniche-staging.example.org/*`
- `portal-web` → Web origins: `https://uniche-staging.example.org`
- Realm Settings → Security Defenses → CSP `frame-ancestors`: add `https://uniche-staging.example.org`

Without these, the login redirect and the silent-SSO check are rejected by Keycloak.

---

## 3. nginx vhost (your proxy — not in this repo)

The container already does SPA history-fallback internally, so a plain proxy_pass is enough:

```nginx
server {
  listen 443 ssl;
  server_name uniche-staging.example.org;
  ssl_certificate     /etc/letsencrypt/live/uniche-staging.example.org/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/uniche-staging.example.org/privkey.pem;

  location / {
    proxy_pass http://127.0.0.1:8082;
    proxy_set_header Host              $host;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
```

---

## 4. Deploy

```bash
cp .env.example .env          # then edit it
docker network create uniche  # once per VM
docker compose up -d --build
# verify the injected config:
curl -s https://uniche-staging.example.org/config.js
```

(For repeatable deploys, build in CI → registry, and replace `build:` with `image:`. The same image
is reconfigured per environment via the `.env` values above — no rebuild needed to change URLs.)

### Smoke test
Open `https://uniche-staging.example.org`, sign in as a realm user. The Dashboard loading and showing
your authorization context proves the whole chain lines up: login → token with `aud: uniche-platform`
→ Catalogue accepts it (issuer + audience + CORS) → context rendered.

---

## 5. Troubleshooting

- **Login fails with a redirect/origin error** → the realm `portal-web` client is missing the staging
  redirect URI / web origin (§2).
- **Dashboard loads but API calls fail (CORS)** → the Catalogue's `CORS_ALLOWED_ORIGINS` is missing
  this Portal's exact origin.
- **Tokens rejected (401) right after login** → `IDP_URL` here and `IDP_ISSUER_URI` on the Catalogue
  don't resolve to the same issuer string (issuer-consistency rule).
- Tokens are held in memory only (never localStorage); there are no secrets in this image.

---

## Continuous deployment (GitHub Actions)

`.github/workflows/ci-cd.yml` builds the image on every pull request, and on every push to `main`
also publishes it to GHCR and deploys it to the VM. It runs no tests.

The `production` environment of the repository needs four **secrets** (not variables):
`DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_SSH_PRIVATE_KEY` and `DEPLOY_SSH_HOST_KEY` (one
`known_hosts` line, from `ssh-keyscan <host>`). The deploy user must be in the `docker` group and
own `/home/localadmin/UNICHEportal`, the directory the workflow deploys to.

The deploy job uploads `compose.prod.yml` and `deploy/deploy.sh` to that directory and runs the
script, which pulls the image by digest, starts the stack and waits for the health checks. The
`.env` there stays as it is and must be `chmod 600`. The image in use is recorded in `.image.env`.

On the VM, use the production file from now on (`docker-compose.yml` would rebuild from the old
checkout):

```bash
cd /home/localadmin/UNICHEportal
docker compose --env-file .env --env-file .image.env -f compose.prod.yml ps
docker compose --env-file .env --env-file .image.env -f compose.prod.yml logs -f
```

To roll back, re-run the deploy job of an earlier successful workflow run.
