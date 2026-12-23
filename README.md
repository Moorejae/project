# Ajaia Docs

A lightweight, clean collaborative document editor inspired by Notion, Linear, and Google Docs. Built with React, TypeScript, Tailwind CSS, and Lucide React.

## Key Features

- **Workspace Dashboard** — View **My Documents** (owned by you, with an `Owner` badge and delete option) and **Shared With Me** (showing an `Owned by [Name]` badge), with tabs and live search.
- **Rich-Text Document Editor** — Distraction-free paper canvas (`contentEditable`) with:
  - Inline editable document title with empty-title validation
  - Sticky formatting toolbar with visible icons for **Text Style** (`Normal Text`, `Heading 1`, `Heading 2`), **Font Family** (`Sans`, `Serif`, `Mono`), **Bold**, **Italic**, **Underline**, **Bulleted List**, and **Numbered List**
  - Keyboard shortcuts (`Cmd/Ctrl+B`, `Cmd/Ctrl+I`, `Cmd/Ctrl+U`, `Cmd/Ctrl+S`)
  - Live save status indicator (`All changes saved`, `Saving...`, `Unsaved changes`) with 600ms debounced autosave and manual Save button
- **Document Sharing** — Track clear ownership per document, grant or revoke collaborator access via one-click workspace member toggles or validated email invites, and enforce owner-only deletion and permission management.
- **File Import Flow** — Convert uploaded documents directly into new editable documents owned by the active user and open them straight in the editor.

## Supported File Types (Import)

The **Import File (.md, .txt)** flow supports:

| Format | Extension | Max Size | Conversion |
| :--- | :--- | :--- | :--- |
| Markdown | `.md` | 2 MB | Headings (`#`, `##`), `**bold**`, `*italic*`, bullet lists (`-`), and numbered lists (`1.`) converted to clean, XSS-safe HTML |
| Plain Text | `.txt` | 2 MB | Preserves paragraphs and line breaks safely as HTML |

Unsupported file extensions (e.g., `.pdf`, `.exe`, `.docx`) and files exceeding 2 MB are rejected with an inline validation error message.

Inside the editor toolbar, editors can also:
- **Import into draft** — Load a `.txt` or `.md` file (max 2 MB) directly into the open document by either appending to or replacing the current body content.
- **Attach** — Upload reference files associated with a document (`.pdf`, `.txt`, `.md`, `.csv`, `.json`, `.png`, `.jpg`, `.jpeg`, `.webp`, `.doc`, `.docx`; max 1 MB per file). Collaborators with edit access can add or remove attachments, and anyone with view access can download them.

## Demo Workspace Accounts (User Switcher)

No login screen or OAuth setup is required. Use the **Active Workspace User** dropdown in the top-right header to switch between seeded users in one click:

- **Alice Chen** (`alice@ajaia.test`) — Initials `AC` (Indigo) · Owns both seeded documents
- **Bob Rivera** (`bob@ajaia.test`) — Initials `BR` (Emerald) · Collaborator on Alice's *Q1 Collaborative Workspace Roadmap*
- **Charlie Kim** (`charlie@ajaia.test`) — Initials `CK` (Amber) · Starts with empty *My Documents* and *Shared With Me* views

## Persistence Architecture

All documents, rich-text HTML formatting/structure, selected document font family, and sharing permissions persist in a database behind a REST API.

Data operations (`getDocuments`, `getDocumentById`, `createDocument`, `updateDocument`, `deleteDocument`, `shareDocument`, `revokeShare`) are isolated inside `src/services/documentService.ts`, which calls `/api/*` with an `X-User-Email` header identifying the active workspace user.

Two interchangeable backends implement the same REST contract:

- **Local / Node** — `server/` (Express + built-in `node:sqlite`, zero external services). Run with `npm run dev` (API on :8787 + Vite on :3000) or `npm start` (serves `dist/` + API on :8787).
- **Cloudflare Worker + D1** — `worker/index.js` + `worker/wrangler.jsonc` (production). Deployed at https://cloudvoid.online.

### API summary

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/health` | Health check |
| GET | `/api/users` | Seeded workspace users |
| GET | `/api/documents` | Documents owned by or shared with the caller |
| POST | `/api/documents` | Create a document |
| GET / PATCH / DELETE | `/api/documents/:id` | Read / edit / delete (owner only) |
| POST | `/api/documents/:id/shares` | Grant access (owner only) |
| DELETE | `/api/documents/:id/shares/:email` | Revoke access (owner only) |
| GET / POST | `/api/documents/:id/attachments` | List / upload attachments (raw body + `X-File-Name`) |
| GET | `/api/attachments/:id` | Download an attachment |

Authentication is mocked for this scoped assignment: requests carry `X-User-Email` identifying one of the seeded users.

## Local Setup & Run

```bash
npm install --legacy-peer-deps
npm run dev          # API on :8787 + Vite on :3000 (proxies /api)
```

Or run the production build locally:

```bash
npm run build
npm start            # Express serves dist/ + API on :8787
```

## Testing & Verification

Run the API integration tests (7 tests: health, auth, document lifecycle, sharing rules, attachments, 404s):

```bash
npm test
```

Run the Markdown parser unit tests:

```bash
npx --yes tsx --test src/utils/markdown.test.ts
```

Build the production bundle:

```bash
npm run build
```

## Deployment (Cloudflare)

The production app runs as a Cloudflare Worker with static assets and a D1 database:

```bash
npm run build
npx wrangler deploy --config worker/wrangler.jsonc
```

See `HANDOFF.md` for the full deploy/verification runbook and `MISTAKES.md` for lessons learned during the build.
