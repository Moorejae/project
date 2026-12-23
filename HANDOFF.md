# HANDOFF — Ajaia Docs (AI-Native Full Stack Assignment)

> Read this first. It is the single source of truth for what exists, how it is wired, and what is left.
> Last updated: 2026-12-23 (evening, Europe/London).

## TL;DR

- **Product:** Ajaia Docs — lightweight collaborative document editor (React + Vite + TS frontend, originally a Google AI Studio UI).
- **Backend:** Two interchangeable implementations of the same REST contract:
  1. **Local/Node** — Express + `node:sqlite` in `server/` (zero external deps, runs on Node 24+).
  2. **Cloudflare Worker + D1** — `worker/index.js` + `worker/wrangler.jsonc`, deployed to production.
- **Live URL:** https://cloudvoid.online (also https://www.cloudvoid.online). The old CloudVoid wallet Worker was detached from the domain; the `cloudvoid-wallet` Worker script still exists in the account but is no longer routed.
- **Cloudflare account:** `f71de1ae7b096e398932a9e669d8d789` (zone `cloudvoid.online`, id `beb61e638c6f02c8fae10d595c9b0661`).
- **D1 database:** `ajaia-docs`, id `43a30490-ef58-43d1-8fff-9c20caf0ce96`, region WEUR.
- **Worker:** `ajaia-docs`, routes `cloudvoid.online/*` and `www.cloudvoid.online/*`.
- **Git:** local repo at `C:\Users\hp\Downloads\ajaia\project` (cloned from `Moorejae/project`). Changes are **uncommitted**; see "Git state" below.

## Repo layout

```
project/
  src/                     React UI (unchanged except documentService.ts)
    services/documentService.ts   ← now calls /api instead of localStorage
    components/…            Dashboard, Editor, Import, Share, Rename, Delete modals
    utils/markdown.ts       markdown/txt → safe HTML (used by Import flow)
  server/                  Node/Express backend (local + any Node host)
    index.mjs              REST API + serves dist/ SPA
    db.mjs                 schema, seed, queries (node:sqlite)
    test/api.test.mjs      7 node:test integration tests (spawns server on :8799)
  worker/                  Cloudflare Worker backend (production)
    index.js               same REST contract, D1-backed
    wrangler.jsonc         Worker config (assets + D1 + routes)
    schema.sql             D1 schema
    seed.sql               D1 seed (3 users, 2 docs, 1 share)
  dist/                    Vite build output (served by both backends)
  vite.config.ts           dev proxy /api → localhost:8787
  package.json             dev / dev:api / dev:web / start / build / test
```

## API contract (identical in server/ and worker/)

Auth is mocked: every request must send `X-User-Email: <seeded user email>`. Seeded users:
`alice@ajaia.test`, `bob@ajaia.test`, `charlie@ajaia.test`. Unknown/missing → 401.

| Method | Path | Notes |
|---|---|---|
| GET | `/api/health` | `{ok, service, time}` |
| GET | `/api/users` | seeded users |
| GET | `/api/documents` | docs owned by or shared with caller, newest first |
| POST | `/api/documents` | `{title?, contentHtml?, fontFamily?}` → 201 |
| GET | `/api/documents/:id` | 403 if not owner/shared; 404 unknown |
| PATCH | `/api/documents/:id` | any collaborator may edit; validates title (≤140, non-empty), fontFamily ∈ sans/serif/mono |
| DELETE | `/api/documents/:id` | owner only (403 otherwise); cascades shares + attachments |
| POST | `/api/documents/:id/shares` | owner only; body `{email}`; 400 on invalid/self |
| DELETE | `/api/documents/:id/shares/:email` | owner only; URL-encoded email |
| GET/POST | `/api/documents/:id/attachments` | POST raw body + `X-File-Name` header (URL-encoded) + Content-Type; 10 MB limit |
| GET | `/api/attachments/:id` | 403 unless caller can access parent doc |

Errors are always JSON `{error: "..."}`. 204 on delete.

## How to run locally

```powershell
cd C:\Users\hp\Downloads\ajaia\project
npm install --legacy-peer-deps      # peer conflict: vite 8.4.5 wants esbuild ^0.27 vs pinned ^0.25
npm run dev                          # api on :8787 + vite on :3000 (proxies /api)
# or:
npm run dev:api                      # just the API
npm run build                        # vite build → dist/
npm start                            # Express serves dist/ + API on :8787
npm test                             # node --test server/test/api.test.mjs (7 tests)
```

Local DB lives at `data/ajaia.db` (created on first run, seeded automatically).

## How to deploy (Cloudflare)

Wrangler auth for this account is the **Global API Key** (not a Bearer token). It is read from
`C:\Users\hp\Downloads\REZMO-FRONTEND-DESIGN-SPEC\REZMO_BACKEND\.env` (`Cloudflare_API_KEY`,
`CLOUDFLARE_ACCOUNT_EMAIL`, `CLOUDFLARE_ACCOUNT_ID`). Do **not** paste the key into files or chat.

```powershell
$lines = Get-Content "$env:USERPROFILE\Downloads\REZMO-FRONTEND-DESIGN-SPEC\REZMO_BACKEND\.env"
$env:CLOUDFLARE_API_KEY      = (($lines | ? { $_ -match '^\s*Cloudflare_API_KEY\s*=' } | select -First 1) -replace '^\s*Cloudflare_API_KEY\s*=\s*','' -replace '["'']','').Trim()
$env:CLOUDFLARE_EMAIL        = (($lines | ? { $_ -match '^\s*CLOUDFLARE_ACCOUNT_EMAIL\s*=' } | select -First 1) -replace '^\s*CLOUDFLARE_ACCOUNT_EMAIL\s*=\s*','' -replace '["'']','').Trim()
$env:CLOUDFLARE_ACCOUNT_ID   = (($lines | ? { $_ -match '^\s*CLOUDFLARE_ACCOUNT_ID\s*=' } | select -First 1) -replace '^\s*CLOUDFLARE_ACCOUNT_ID\s*=\s*','' -replace '["'']','').Trim()
cd C:\Users\hp\Downloads\ajaia\project
npm run build
npx wrangler deploy --config worker/wrangler.jsonc
```

D1 schema/seed were applied via the D1 HTTP query endpoint (see MISTAKES.md for the exact call).
To re-apply: POST `worker/schema.sql` then `worker/seed.sql` to
`https://api.cloudflare.com/client/v4/accounts/<acct>/d1/database/<db>/query` with body `{"sql":"..."}`
and headers `X-Auth-Key` + `X-Auth-Email`.

## DNS / routing state on cloudvoid.online

- `A cloudvoid.online → 192.0.2.1` (proxied) — placeholder origin required for the Worker route to resolve.
- `CNAME www.cloudvoid.online → cloudvoid.online` (proxied).
- `A api.cloudvoid.online → 138.2.225.202` (proxied) — **left untouched**; belongs to the old CloudVoid backend.
- MX/TXT records untouched (email still works).
- Worker custom domain `cloudvoid.online → cloudvoid-wallet` was **deleted**; the `ajaia-docs` Worker now serves the domain via routes.

## Verification done (all green)

- `npm test` → 7/7 pass.
- `npm run build` → succeeds.
- Production smoke tests on `https://cloudvoid.online`:
  - `GET /api/health` → `{ok:true, service:"ajaia-api"}`
  - `GET /` and `/some/spa/route` → 200 (SPA fallback), title `Ajaia Docs`
  - `www.cloudvoid.online` → 200
  - create → patch (title/html/font) → reopen → share bob → bob reads → bob delete 403 → charlie read 403 → revoke → delete → 404
  - attachment upload → list → download returns exact bytes → charlie download 403
- D1 state after cleanup: 3 users, 2 seeded docs, 1 share, 0 attachments.

## CI/CD (auto-deploy on push to main)

`.github/workflows/deploy.yml` runs on every push to `main` (and `workflow_dispatch`):
`npm ci --legacy-peer-deps` → `npm run lint` → `npm test` → `npm run build` → `wrangler deploy --config worker/wrangler.jsonc`.

Required GitHub repo secrets (already set):
- `CLOUDFLARE_API_TOKEN` — scoped token `ajaia-docs-ci` (Workers Scripts Write, Workers Routes Write, DNS Read/Write, Workers Scripts Read; account + `cloudvoid.online` zone). Created 2026-12-23; the value is only in the GitHub secret, not in any file.
- `CLOUDFLARE_ACCOUNT_ID` — `f71de1ae7b096e398932a9e669d8d789`.

If the token ever needs rotating: create a new token via the Global API Key (`POST /user/tokens`), set it as the `CLOUDFLARE_API_TOKEN` secret, delete the old token.

A Cloudflare Pages project (`ajaia-docs`, `ajaia-docs-9ue.pages.dev`) was briefly created to test Pages auto-deploy; it was deleted because the Worker is the production host. A `.npmrc` with `legacy-peer-deps=true` was added so `npm ci` works in CI/Pages.

## Git state

All committed and pushed. Latest commits on `main`:
- `46542c1` feat: add Express + Cloudflare Worker backends with D1 persistence and API tests
- `78e13ab` chore: add .npmrc with legacy-peer-deps for Cloudflare Pages build
- `1350a9e` ci: add GitHub Actions workflow to deploy Worker on push to main
- `44c78fd` ci: trigger deploy workflow

## What is intentionally NOT done (candidate can state in README/SUBMISSION)

- No real auth (mock `X-User-Email` switcher, as designed in the UI).
- No real-time collaboration (no CRDT/WebSocket); autosave is per-user.
- No `.docx`/`.pdf` import (UI supports `.txt`/`.md` only — stated in ImportModal).
- No export, comments, version history (optional stretch items).
- Attachments are stored but not surfaced in the UI (API only).
- No rate limiting / CSRF (out of scope for the assignment).

## Next steps if more time

1. Commit + push to `Moorejae/project` (token in `Downloads\wcm\.env` → `GITHUB_TOKEN`).
2. Add attachment UI (list/download) to DocumentEditor.
3. Add a real login (magic link or simple password) to replace the mock header.
4. Write README/ARCHITECTURE/AI_WORKFLOW/SUBMISSION docs + walkthrough video.
5. Optionally move `api.cloudvoid.online` off the old backend if it is no longer needed.
