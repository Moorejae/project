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

## Demo Workspace Accounts (User Switcher)

No login screen or OAuth setup is required. Use the **Active Workspace User** dropdown in the top-right header to switch between seeded users in one click:

- **Alice Chen** (`alice@ajaia.test`) — Initials `AC` (Indigo) · Owns both seeded documents
- **Bob Rivera** (`bob@ajaia.test`) — Initials `BR` (Emerald) · Collaborator on Alice's *Q1 Collaborative Workspace Roadmap*
- **Charlie Kim** (`charlie@ajaia.test`) — Initials `CK` (Amber) · Starts with empty *My Documents* and *Shared With Me* views

## Persistence Architecture

All documents, rich-text HTML formatting/structure, selected document font family, and sharing permissions persist across browser refreshes.

Data operations (`getDocuments`, `getDocumentById`, `createDocument`, `updateDocument`, `deleteDocument`, `shareDocument`, `revokeShare`) are isolated inside `src/services/documentService.ts`, currently backed by `localStorage` for immediate zero-config testing. This async service boundary can be swapped to a REST API or hosted database (e.g., Cloudflare D1, PostgreSQL, or Firestore) without modifying UI components.

## Testing & Verification

Run unit tests for the Markdown parser, HTML escaping, and validation utilities:

```bash
npx --yes tsx --test src/utils/markdown.test.ts
```

Build the production bundle:

```bash
npm run build
```
