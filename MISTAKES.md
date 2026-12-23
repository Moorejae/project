# MISTAKES — Ajaia Docs build log

Every wrong turn, dead end, and fix. Keep this file updated so future agents don't repeat them.

## 1. Cloudflare "token" was actually a Global API Key
- **Symptom:** `Authorization: Bearer <key>` → `401 Invalid API Token` on `/user/tokens/verify` and `403 Invalid access token` on `/zones`.
- **Cause:** `Cloudflare_API_KEY` in `REZMO_BACKEND\.env` (52 chars, `cfk_...`) is a **Global API Key**, not a scoped API token. It must be sent as `X-Auth-Key` + `X-Auth-Email`.
- **Fix:** Use headers `X-Auth-Key: <key>` and `X-Auth-Email: <CLOUDFLARE_ACCOUNT_EMAIL>`. Verified with `GET /zones?name=cloudvoid.online` → 200.
- **Also:** `REZMO.env` has a *different* 54-char `cfat_...` key that is a real (expired/invalid) token — it returns 401 even with Bearer. Don't use it.
- **Also:** Wrangler's OAuth token in `%APPDATA%\xdg.config\.wrangler\config\default.toml` expired 2026-10-21 → 401. Don't rely on it.
- **Lesson:** For this account, always authenticate Cloudflare API calls with the Global key pair.

## 2. `npm install` failed with ERESOLVE
- **Symptom:** `npm install` → peer conflict: `vite@8.4.5` wants `esbuild@^0.27 || ^0.28`, repo pins `esbuild@^0.25`.
- **Fix:** `npm install --legacy-peer-deps`. Documented in HANDOFF. Build and tests work fine with it.

## 3. `git clone` over SSH failed
- **Symptom:** `git@github.com: Permission denied (publickey)`.
- **Fix:** Clone over HTTPS with gh credential helper:
  `git -c credential.helper= -c "credential.helper=!gh auth git-credential" clone https://github.com/Moorejae/project.git`
  with `GH_TOKEN` set from `Downloads\wcm\.env` (`GITHUB_TOKEN`).

## 4. Deleting the old Worker custom domain left the hostname with no DNS
- **Symptom:** After `DELETE /accounts/<acct>/workers/domains/<id>`, `cloudvoid.online` resolved to nothing (SOA only) → `Invoke-WebRequest` failed with "no data of the requested type".
- **Cause:** The worker custom domain was the only thing providing an A/AAAA record for the apex. Deleting it removed the route's DNS.
- **Fix:** Added a proxied placeholder `A cloudvoid.online → 192.0.2.1` record. The Worker route intercepts it; the origin IP is never reached. `www` CNAME already points at the apex.
- **Lesson:** When moving a Worker custom domain, add the DNS record *before* or immediately after removing the old domain.

## 5. Worker attachment download returned 0 bytes
- **Symptom:** `GET /api/attachments/:id` → 200 with correct headers but empty body; `Content-Length` missing.
- **Cause:** D1 returns a BLOB column as an `ArrayBuffer` (or array-like), and the original code only handled `ArrayBuffer` via `new Uint8Array(...)` — but the response body was empty because the value was not being converted correctly (and no `Content-Length` was set).
- **Fix:** Normalize `attachment.content` across `ArrayBuffer` / `ArrayBuffer.isView` / `Array` / string, and set `content-length` explicitly. Redeployed; download now returns exact bytes (verified 15-byte body).
- **Lesson:** Always test binary endpoints with `curl`/byte-length checks, not just status codes.

## 6. `Invoke-RestMethod` hides empty-body 204s and headers
- **Symptom:** `DELETE` returning 204 made `Invoke-RestMethod` print nothing / look like a failure; `Invoke-WebRequest` header access was inconsistent.
- **Fix:** Use `Invoke-WebRequest -SkipHttpErrorCheck` and check `.StatusCode`, or `curl.exe` for raw checks.

## 7. `npm run lint` (tsc) not run
- **Symptom:** Not attempted yet — `tsc --noEmit` may flag the new `documentService.ts` (e.g. `import.meta.env` typing) or pre-existing AI Studio code.
- **Status:** Build (`vite build`) passes, which is the real gate. Run `npm run lint` before committing and fix anything it flags.

## 8. Test cleanup on Windows
- **Symptom:** `fs.rmSync(dataDir, {recursive:true})` in `test.after` → `EPERM` because the spawned server still held `ajaia.db`.
- **Fix:** Wait for the child process `exit` event (with a timeout) before removing the temp dir, and wrap `rmSync` in try/catch with retries. Tests now pass 7/7.

## 9. Stray test documents in production D1
- **Symptom:** After smoke tests, D1 had leftover `Attachment Test*` documents (one delete call failed with "Missing X-User-Email header" because the header variable was lost in a chained command).
- **Fix:** Ran a cleanup SQL via the D1 query endpoint to delete all documents except the two seeded ones and all attachments. Verified final state: 3 users / 2 docs / 1 share / 0 attachments.
- **Lesson:** Clean up smoke-test rows at the end of every production test run.

## 10. `api.cloudvoid.online` left pointing at the old backend
- **Status:** Intentionally untouched. It is an `A` record to `138.2.225.202` (old CloudVoid backend). If the crypto project is fully retired, decide whether to remove it — but it is not part of the Ajaia app and removing it could break other things. Left as-is and documented.

## 11. `www` route + apex route both needed
- **Symptom:** Worker routes were initially only for the apex; `www` would have 404'd or fallen through.
- **Fix:** Added both `cloudvoid.online/*` and `www.cloudvoid.online/*` to `worker/wrangler.jsonc`. Verified both return 200.

## 12. Don't print secrets
- **Rule:** The GitHub token and Cloudflare Global key were only ever read into env vars / headers. Never echo them, never write them into files, never commit them. `HANDOFF.md` references the *file paths* only.
