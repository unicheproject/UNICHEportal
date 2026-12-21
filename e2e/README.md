# Roles & permissions end-to-end test

`roles.e2e.ts` walks every row of `permission matrix.xlsx` (MA = Organisation Manager,
ME = Organisation Member, CU = Project Curator) through the real Portal UI, the reference tool
UI and the public Experience app, and checks that the server refuses what the UI hides.
Publication exists only in the reference tool, so the publish rows are checked there.

## Prerequisites (all local)
- Catalogue on `http://localhost:8080`, Portal on `http://localhost:8082`, both on the real IdP.
- The reference implementation stack running, with its backend pointed at the **local** Catalogue,
  for example from the reference implementation repository:
  `CATALOGUE_BASE_URL=http://<docker gateway>:8080 docker compose up -d --no-deps tool_authoring_backend`.
  The test checks this and stops if the tool answers from another Catalogue.
- Four IdP test accounts: a platform admin, and three accounts without admin rights
  (manager, member, curator).
- `.env.e2e.local` (git-ignored): copy `.env.e2e.example` and fill in the passwords. Never commit it.
- `E2E_BROWSER_PATH`: a Chromium-based browser that renders text on this machine.

## Run
```bash
npm run test:e2e          # headless
npm run test:e2e:headed   # visible: one window at a time (the current person), slowed down
npx playwright show-report e2e/playwright-report
```
Each run creates its own organisation and projects (`E2E Roles <run>`), leaves everything
unpublished and soft-deletes its data at the end (`E2E_KEEP_DATA=1` keeps it). Checks are soft:
every row runs, and the run fails if any check failed.
