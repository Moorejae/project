import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = process.env.AJAIA_DATA_DIR || path.resolve(process.cwd(), 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

export const DB_PATH = path.join(DATA_DIR, 'ajaia.db');
export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    email TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    initials TEXT NOT NULL,
    color TEXT NOT NULL DEFAULT 'slate',
    role TEXT
  );

  CREATE TABLE IF NOT EXISTS documents (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    content_html TEXT NOT NULL DEFAULT '<p><br></p>',
    font_family TEXT NOT NULL DEFAULT 'sans',
    visibility TEXT NOT NULL DEFAULT 'private',
    workspace_id TEXT,
    owner_email TEXT NOT NULL REFERENCES users(email),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS shares (
    document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    email TEXT NOT NULL REFERENCES users(email),
    permission TEXT NOT NULL DEFAULT 'edit',
    status TEXT NOT NULL DEFAULT 'accepted',
    granted_at TEXT NOT NULL,
    granted_by TEXT NOT NULL,
    PRIMARY KEY (document_id, email)
  );

  CREATE TABLE IF NOT EXISTS attachments (
    id TEXT PRIMARY KEY,
    document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    file_name TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    size INTEGER NOT NULL,
    content BLOB NOT NULL,
    uploaded_by TEXT NOT NULL,
    uploaded_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS workspaces (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    owner_email TEXT NOT NULL REFERENCES users(email),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS workspace_members (
    workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    email TEXT NOT NULL REFERENCES users(email),
    status TEXT NOT NULL DEFAULT 'accepted',
    role TEXT NOT NULL DEFAULT 'editor',
    added_at TEXT NOT NULL,
    PRIMARY KEY (workspace_id, email)
  );

  CREATE TABLE IF NOT EXISTS document_versions (
    id TEXT PRIMARY KEY,
    document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    content_html TEXT NOT NULL,
    font_family TEXT NOT NULL DEFAULT 'sans',
    saved_at TEXT NOT NULL,
    saved_by TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT ''
  );

  CREATE INDEX IF NOT EXISTS idx_documents_owner ON documents(owner_email);
  CREATE INDEX IF NOT EXISTS idx_documents_workspace ON documents(workspace_id);
  CREATE INDEX IF NOT EXISTS idx_shares_email ON shares(email);
  CREATE INDEX IF NOT EXISTS idx_attachments_document ON attachments(document_id);
  CREATE INDEX IF NOT EXISTS idx_workspace_members_email ON workspace_members(email);
`);

// Lightweight migrations for pre-existing local databases.
function ensureColumn(table, column, ddl) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
  if (!columns.includes(column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${ddl}`);
  }
}
ensureColumn('documents', 'visibility', "visibility TEXT NOT NULL DEFAULT 'private'");
ensureColumn('documents', 'workspace_id', 'workspace_id TEXT');
ensureColumn('shares', 'permission', "permission TEXT NOT NULL DEFAULT 'edit'");
ensureColumn('shares', 'status', "status TEXT NOT NULL DEFAULT 'accepted'");
ensureColumn('workspace_members', 'status', "status TEXT NOT NULL DEFAULT 'accepted'");
ensureColumn('workspace_members', 'role', "role TEXT NOT NULL DEFAULT 'editor'");

export const SEEDED_USERS = [
  {
    email: 'alice@ajaia.test',
    name: 'Alice Chen',
    initials: 'AC',
    color: 'indigo',
    role: 'Product Lead',
  },
  {
    email: 'bob@ajaia.test',
    name: 'Bob Rivera',
    initials: 'BR',
    color: 'emerald',
    role: 'Staff Engineer',
  },
  {
    email: 'charlie@ajaia.test',
    name: 'Charlie Kim',
    initials: 'CK',
    color: 'amber',
    role: 'Design Director',
  },
];

function seedIfEmpty() {
  const count = db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
  if (count > 0) return;

  const insertUser = db.prepare(
    'INSERT INTO users (email, name, initials, color, role) VALUES (?, ?, ?, ?, ?)'
  );
  for (const u of SEEDED_USERS) {
    insertUser.run(u.email, u.name, u.initials, u.color, u.role ?? null);
  }

  const now = Date.now();
  const iso = (msAgo) => new Date(now - msAgo).toISOString();
  const fiveDaysAgo = iso(120 * 60 * 60 * 1000);
  const threeDaysAgo = iso(72 * 60 * 60 * 1000);
  const oneDayAgo = iso(26 * 60 * 60 * 1000);
  const sixHoursAgo = iso(6 * 60 * 60 * 1000);
  const twoHoursAgo = iso(2 * 60 * 60 * 1000);

  const insertDoc = db.prepare(
    `INSERT INTO documents (id, title, content_html, font_family, visibility, workspace_id, owner_email, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  insertDoc.run(
    'doc-q1-product-brief',
    'Q1 Collaborative Workspace Roadmap',
    [
      '<h1>Q1 Collaborative Workspace Roadmap</h1>',
      '<p>This brief outlines the core product milestones for <strong>Ajaia Docs</strong> this quarter. Our focus remains on speed, predictable autosave, and effortless team sharing.</p>',
      '<h2>Core Priorities</h2>',
      '<ul>',
      '<li><strong>Instant document creation:</strong> Start writing in under a second with zero setup friction.</li>',
      '<li><strong>Reliable formatting toolbar:</strong> Clean headings, emphasis styles, and structured lists that behave consistently.</li>',
      '<li><strong>Markdown &amp; plain text import:</strong> Bring existing notes directly into the workspace with format validation.</li>',
      '</ul>',
      '<h2>Review Cadence</h2>',
      '<ol>',
      '<li>Engineering design review every Tuesday morning.</li>',
      '<li>Shared stakeholder walkthrough with <em>Bob Rivera</em> and <em>Charlie Kim</em> on Thursdays.</li>',
      '<li>Weekly polish pass focusing on keyboard accessibility and mobile responsiveness.</li>',
      '</ol>',
    ].join(''),
    'sans',
    'private',
    null,
    'alice@ajaia.test',
    fiveDaysAgo,
    twoHoursAgo
  );

  insertDoc.run(
    'doc-launch-checklist',
    'Editorial Style Guide & Launch Notes',
    [
      '<h1>Editorial Style Guide</h1>',
      '<p>A lightweight writing reference to keep internal product memos, release notes, and technical specifications crisp and easy to scan.</p>',
      '<h2>Voice and Tone</h2>',
      '<ul>',
      '<li>Write in <strong>short, direct sentences</strong> that respect the reader&rsquo;s time.</li>',
      '<li>Prefer concrete verbs over vague filler phrases.</li>',
      '<li>Use <em>sentence case</em> for headings and interface controls.</li>',
      '</ul>',
      '<h2>Pre-Publish Checklist</h2>',
      '<ol>',
      '<li>Confirm the document title clearly reflects the main topic.</li>',
      '<li>Verify shared permissions before circulating the link to collaborators.</li>',
      '<li>Double-check that key action items and owners are clearly listed.</li>',
      '</ol>',
    ].join(''),
    'sans',
    'private',
    null,
    'alice@ajaia.test',
    threeDaysAgo,
    oneDayAgo
  );

  insertDoc.run(
    'doc-ws-architecture-notes',
    'Shared Team Onboarding Checklist',
    [
      '<h1>Shared Team Onboarding Checklist</h1>',
      '<p>Every member of the <strong>Product &amp; Engineering</strong> workspace can view, edit, and import documents directly into this directory.</p>',
      '<h2>First Week Goals</h2>',
      '<ul>',
      '<li>Review the latest product specs and quarterly roadmap notes.</li>',
      '<li>Add your technical design drafts directly into this workspace.</li>',
      '<li>Invite additional teammates when kicking off a new initiative.</li>',
      '</ul>',
    ].join(''),
    'sans',
    'private',
    'ws-product-engineering',
    'alice@ajaia.test',
    threeDaysAgo,
    sixHoursAgo
  );

  db.prepare(
    'INSERT INTO shares (document_id, email, permission, granted_at, granted_by) VALUES (?, ?, ?, ?, ?)'
  ).run('doc-q1-product-brief', 'bob@ajaia.test', 'edit', oneDayAgo, 'alice@ajaia.test');

  db.prepare(
    'INSERT INTO workspaces (id, name, description, owner_email, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(
    'ws-product-engineering',
    'Product & Engineering',
    'Shared specs, architecture notes, and release plans visible to the whole team.',
    'alice@ajaia.test',
    fiveDaysAgo,
    sixHoursAgo
  );
  db.prepare(
    'INSERT INTO workspace_members (workspace_id, email, added_at) VALUES (?, ?, ?)'
  ).run('ws-product-engineering', 'bob@ajaia.test', fiveDaysAgo);
}

seedIfEmpty();

function bytesToBase64(bytes) {
  return Buffer.from(bytes).toString('base64');
}

function parseDataUrl(dataUrl) {
  const match = /^data:([^;,]*)(;base64)?,(.*)$/s.exec(dataUrl || '');
  if (!match) return null;
  const mimeType = match[1] || 'application/octet-stream';
  const isBase64 = Boolean(match[2]);
  const raw = match[3] || '';
  const buffer = isBase64 ? Buffer.from(raw, 'base64') : Buffer.from(decodeURIComponent(raw), 'utf8');
  return { mimeType, buffer };
}

export function getSharesForDocument(documentId) {
  return db
    .prepare(
      'SELECT email, permission, status, granted_at, granted_by FROM shares WHERE document_id = ? ORDER BY granted_at ASC'
    )
    .all(documentId)
    .map((s) => ({
      email: s.email,
      permission: s.permission === 'view' ? 'view' : 'edit',
      status: s.status === 'pending' || s.status === 'declined' ? s.status : 'accepted',
      grantedAt: s.granted_at,
      grantedBy: s.granted_by,
    }));
}

export function getAttachmentsForDocument(documentId) {
  return db
    .prepare(
      'SELECT id, file_name, mime_type, size, content, uploaded_by, uploaded_at FROM attachments WHERE document_id = ? ORDER BY uploaded_at ASC'
    )
    .all(documentId)
    .map((a) => ({
      id: a.id,
      name: a.file_name,
      mimeType: a.mime_type,
      size: a.size,
      dataUrl: `data:${a.mime_type};base64,${bytesToBase64(a.content)}`,
      uploadedAt: a.uploaded_at,
      uploadedBy: a.uploaded_by,
    }));
}

export function getVersionsForDocument(documentId) {
  return db
    .prepare(
      'SELECT id, title, content_html, font_family, saved_at, saved_by, note FROM document_versions WHERE document_id = ? ORDER BY saved_at DESC LIMIT 25'
    )
    .all(documentId)
    .map((v) => ({
      id: v.id,
      title: v.title,
      contentHtml: v.content_html,
      fontFamily: v.font_family,
      savedAt: v.saved_at,
      savedBy: v.saved_by,
      note: v.note,
    }));
}

export function rowToDocument(row) {
  return {
    id: row.id,
    title: row.title,
    contentHtml: row.content_html,
    fontFamily: row.font_family,
    visibility: row.visibility === 'public' ? 'public' : 'private',
    workspaceId: row.workspace_id || null,
    attachments: getAttachmentsForDocument(row.id),
    versions: getVersionsForDocument(row.id),
    ownerEmail: row.owner_email,
    shares: getSharesForDocument(row.id),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function saveDocumentVersion(docId, email, note) {
  const doc = getDocumentWithShares(docId);
  if (!doc) return null;
  const id = `ver-${crypto.randomUUID()}`;
  const savedAt = new Date().toISOString();
  db.prepare(
    `INSERT INTO document_versions (id, document_id, title, content_html, font_family, saved_at, saved_by, note)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    docId,
    doc.title,
    doc.contentHtml,
    doc.fontFamily || 'sans',
    savedAt,
    email.toLowerCase(),
    (note || '').trim() || 'Saved checkpoint'
  );
  db.prepare('UPDATE documents SET updated_at = ? WHERE id = ?').run(savedAt, docId);
  return getDocumentWithShares(docId);
}

export function restoreDocumentVersion(docId, versionId, email) {
  const doc = getDocumentWithShares(docId);
  if (!doc) return null;
  const target = (doc.versions ?? []).find((v) => v.id === versionId);
  if (!target) return null;
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO document_versions (id, document_id, title, content_html, font_family, saved_at, saved_by, note)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    `ver-${crypto.randomUUID()}`,
    docId,
    doc.title,
    doc.contentHtml,
    doc.fontFamily || 'sans',
    now,
    email.toLowerCase(),
    'Before restore'
  );
  db.prepare(
    'UPDATE documents SET title = ?, content_html = ?, font_family = ?, updated_at = ? WHERE id = ?'
  ).run(target.title, target.contentHtml, target.fontFamily || 'sans', now, docId);
  return getDocumentWithShares(docId);
}

export function getDocumentWithShares(id) {
  const row = db.prepare('SELECT * FROM documents WHERE id = ?').get(id);
  if (!row) return null;
  return rowToDocument(row);
}

export function getWorkspace(id) {
  if (!id) return null;
  const row = db.prepare('SELECT * FROM workspaces WHERE id = ?').get(id);
  if (!row) return null;
  const members = db
    .prepare('SELECT email, status, role FROM workspace_members WHERE workspace_id = ? ORDER BY added_at ASC')
    .all(id);
  const accepted = members.filter((m) => m.status !== 'pending');
  const pending = members.filter((m) => m.status === 'pending');
  const memberRoles = {};
  for (const m of accepted) memberRoles[m.email] = m.role === 'admin' || m.role === 'viewer' ? m.role : 'editor';
  const pendingMemberRoles = {};
  for (const m of pending) pendingMemberRoles[m.email] = m.role === 'admin' || m.role === 'viewer' ? m.role : 'editor';
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    ownerEmail: row.owner_email,
    memberEmails: accepted.map((m) => m.email),
    memberRoles,
    pendingMemberEmails: pending.map((m) => m.email),
    pendingMemberRoles,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function listDocumentsForUser(email) {
  const rows = db.prepare('SELECT * FROM documents ORDER BY updated_at DESC').all();
  return rows
    .map((row) => rowToDocument(row))
    .filter((doc) => getUserDocumentPermission(doc, email) !== 'none');
}

export function listWorkspacesForUser(email) {
  const normalized = email.toLowerCase();
  const rows = db
    .prepare(
      `SELECT DISTINCT w.* FROM workspaces w
       LEFT JOIN workspace_members m ON m.workspace_id = w.id
       WHERE lower(w.owner_email) = ? OR lower(m.email) = ?
       ORDER BY w.updated_at DESC`
    )
    .all(normalized, normalized);
  return rows.map((row) => getWorkspace(row.id));
}

export function getUserWorkspaceRole(workspace, email) {
  if (!workspace) return 'none';
  const normalized = email.toLowerCase();
  if (workspace.ownerEmail.toLowerCase() === normalized) return 'owner';
  if (!workspace.memberEmails.some((m) => m.toLowerCase() === normalized)) return 'none';
  const roleMap = workspace.memberRoles ?? {};
  const key = Object.keys(roleMap).find((k) => k.toLowerCase() === normalized);
  const role = key ? roleMap[key] : undefined;
  return role === 'admin' || role === 'viewer' ? role : 'editor';
}

export function isUserInWorkspace(workspace, email) {
  return getUserWorkspaceRole(workspace, email) !== 'none';
}

export function canManageWorkspace(workspace, email) {
  const role = getUserWorkspaceRole(workspace, email);
  return role === 'owner' || role === 'admin';
}

export function canContributeToWorkspace(workspace, email) {
  const role = getUserWorkspaceRole(workspace, email);
  return role === 'owner' || role === 'admin' || role === 'editor';
}

export function getUserDocumentPermission(doc, email) {
  const normalized = email.toLowerCase();
  if (doc.ownerEmail.toLowerCase() === normalized) return 'owner';

  const share = doc.shares.find((s) => s.email.toLowerCase() === normalized);
  if (share && (share.status ?? 'accepted') === 'accepted') {
    return share.permission === 'view' ? 'view' : 'edit';
  }

  if (doc.workspaceId) {
    const workspace = getWorkspace(doc.workspaceId);
    if (workspace && workspace.id === doc.workspaceId && canContributeToWorkspace(workspace, normalized)) {
      return 'edit';
    }
  }

  if (doc.visibility === 'public') return 'view';

  return 'none';
}

export function canAccess(doc, email) {
  return getUserDocumentPermission(doc, email) !== 'none';
}

export function canEdit(doc, email) {
  const permission = getUserDocumentPermission(doc, email);
  return permission === 'owner' || permission === 'edit';
}

export function isOwner(doc, email) {
  return doc.ownerEmail.toLowerCase() === email.toLowerCase();
}

export function listUsers() {
  return db.prepare('SELECT email, name, initials, color, role FROM users ORDER BY email').all();
}

export function getUser(email) {
  return db
    .prepare('SELECT email, name, initials, color, role FROM users WHERE lower(email) = lower(?)')
    .get(email);
}

export function createDocument({
  title,
  contentHtml,
  fontFamily,
  visibility,
  workspaceId,
  ownerEmail,
  attachments,
}) {
  const now = new Date().toISOString();
  const id = `doc-${crypto.randomUUID()}`;
  db.prepare(
    `INSERT INTO documents (id, title, content_html, font_family, visibility, workspace_id, owner_email, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    (title || 'Untitled Document').trim() || 'Untitled Document',
    contentHtml ?? '<p><br></p>',
    fontFamily ?? 'sans',
    visibility ?? 'private',
    workspaceId ?? null,
    ownerEmail.toLowerCase(),
    now,
    now
  );
  if (Array.isArray(attachments)) {
    for (const attachment of attachments) {
      const parsed = parseDataUrl(attachment?.dataUrl);
      if (!parsed) continue;
      db.prepare(
        `INSERT INTO attachments (id, document_id, file_name, mime_type, size, content, uploaded_by, uploaded_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        `att-${crypto.randomUUID()}`,
        id,
        String(attachment.name || 'attachment').slice(0, 200),
        attachment.mimeType || parsed.mimeType,
        parsed.buffer.length,
        parsed.buffer,
        ownerEmail.toLowerCase(),
        now
      );
    }
  }
  return getDocumentWithShares(id);
}

export function updateDocument(id, updates, requestingUserEmail) {
  const current = db.prepare('SELECT * FROM documents WHERE id = ?').get(id);
  if (!current) return null;
  const doc = rowToDocument(current);
  if (requestingUserEmail && !canEdit(doc, requestingUserEmail)) {
    const err = new Error('You have view-only access to this document.');
    err.status = 403;
    throw err;
  }
  if (
    updates.visibility !== undefined &&
    requestingUserEmail &&
    !isOwner(doc, requestingUserEmail)
  ) {
    const err = new Error('Only the document owner can change visibility.');
    err.status = 403;
    throw err;
  }
  const title = updates.title !== undefined ? String(updates.title).trim() : doc.title;
  const contentHtml =
    updates.contentHtml !== undefined ? updates.contentHtml : doc.contentHtml;
  const fontFamily =
    updates.fontFamily !== undefined ? updates.fontFamily : doc.fontFamily;
  const visibility =
    updates.visibility !== undefined ? updates.visibility : doc.visibility;
  const workspaceId =
    updates.workspaceId !== undefined ? updates.workspaceId : doc.workspaceId;
  const updatedAt = new Date().toISOString();
  db.prepare(
    `UPDATE documents SET title = ?, content_html = ?, font_family = ?, visibility = ?, workspace_id = ?, updated_at = ?
     WHERE id = ?`
  ).run(title, contentHtml, fontFamily, visibility, workspaceId ?? null, updatedAt, id);
  if (Array.isArray(updates.attachments)) {
    db.prepare('DELETE FROM attachments WHERE document_id = ?').run(id);
    for (const attachment of updates.attachments) {
      const parsed = parseDataUrl(attachment?.dataUrl);
      if (!parsed) continue;
      db.prepare(
        `INSERT INTO attachments (id, document_id, file_name, mime_type, size, content, uploaded_by, uploaded_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        attachment.id || `att-${crypto.randomUUID()}`,
        id,
        String(attachment.name || 'attachment').slice(0, 200),
        attachment.mimeType || parsed.mimeType,
        parsed.buffer.length,
        parsed.buffer,
        attachment.uploadedBy || requestingUserEmail || doc.ownerEmail,
        attachment.uploadedAt || updatedAt
      );
    }
  }
  return getDocumentWithShares(id);
}

export function deleteDocument(id) {
  db.prepare('DELETE FROM documents WHERE id = ?').run(id);
}

export function shareDocument(id, targetEmail, grantedBy, permission = 'edit') {
  const normalized = targetEmail.trim().toLowerCase();
  const existing = db
    .prepare('SELECT status FROM shares WHERE document_id = ? AND lower(email) = ?')
    .get(id, normalized);
  if (existing) {
    db.prepare(
      "UPDATE shares SET permission = ?, status = CASE WHEN status = 'declined' THEN 'pending' ELSE status END WHERE document_id = ? AND lower(email) = ?"
    ).run(permission, id, normalized);
  } else {
    db.prepare(
      "INSERT INTO shares (document_id, email, permission, status, granted_at, granted_by) VALUES (?, ?, ?, 'pending', ?, ?)"
    ).run(id, normalized, permission, new Date().toISOString(), grantedBy.toLowerCase());
  }
  db.prepare('UPDATE documents SET updated_at = ? WHERE id = ?').run(new Date().toISOString(), id);
  return getDocumentWithShares(id);
}

export function respondToDocumentInvite(id, email, action) {
  const normalized = email.trim().toLowerCase();
  const existing = db
    .prepare("SELECT 1 AS x FROM shares WHERE document_id = ? AND lower(email) = ? AND status = 'pending'")
    .get(id, normalized);
  if (!existing) return null;
  db.prepare(
    "UPDATE shares SET status = ? WHERE document_id = ? AND lower(email) = ? AND status = 'pending'"
  ).run(action === 'accept' ? 'accepted' : 'declined', id, normalized);
  db.prepare('UPDATE documents SET updated_at = ? WHERE id = ?').run(new Date().toISOString(), id);
  return getDocumentWithShares(id);
}

export function updateSharePermission(id, targetEmail, permission) {
  db.prepare('UPDATE shares SET permission = ? WHERE document_id = ? AND lower(email) = ?').run(
    permission,
    id,
    targetEmail.trim().toLowerCase()
  );
  db.prepare('UPDATE documents SET updated_at = ? WHERE id = ?').run(new Date().toISOString(), id);
  return getDocumentWithShares(id);
}

export function revokeShare(id, targetEmail) {
  db.prepare('DELETE FROM shares WHERE document_id = ? AND lower(email) = ?').run(
    id,
    targetEmail.trim().toLowerCase()
  );
  db.prepare('UPDATE documents SET updated_at = ? WHERE id = ?').run(new Date().toISOString(), id);
  return getDocumentWithShares(id);
}

export function addAttachment({ documentId, fileName, mimeType, size, content, uploadedBy }) {
  const id = `att-${crypto.randomUUID()}`;
  const uploadedAt = new Date().toISOString();
  db.prepare(
    `INSERT INTO attachments (id, document_id, file_name, mime_type, size, content, uploaded_by, uploaded_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, documentId, fileName, mimeType, size, content, uploadedBy, uploadedAt);
  return { id, documentId, fileName, mimeType, size, uploadedBy, uploadedAt };
}

export function removeAttachment(documentId, attachmentId) {
  db.prepare('DELETE FROM attachments WHERE id = ? AND document_id = ?').run(attachmentId, documentId);
  db.prepare('UPDATE documents SET updated_at = ? WHERE id = ?').run(new Date().toISOString(), documentId);
}

export function listAttachments(documentId) {
  return db
    .prepare(
      'SELECT id, document_id, file_name, mime_type, size, uploaded_by, uploaded_at FROM attachments WHERE document_id = ? ORDER BY uploaded_at DESC'
    )
    .all(documentId)
    .map((a) => ({
      id: a.id,
      documentId: a.document_id,
      fileName: a.file_name,
      mimeType: a.mime_type,
      size: a.size,
      uploadedBy: a.uploaded_by,
      uploadedAt: a.uploaded_at,
    }));
}

export function getAttachment(id) {
  return db.prepare('SELECT * FROM attachments WHERE id = ?').get(id);
}

export function createWorkspace({ name, description, ownerEmail, memberEmails, memberRoles }) {
  const now = new Date().toISOString();
  const id = `ws-${crypto.randomUUID()}`;
  const normalizedOwner = ownerEmail.toLowerCase();
  const members = Array.from(
    new Set(
      (memberEmails ?? [])
        .map((e) => String(e).trim().toLowerCase())
        .filter((e) => e && e !== normalizedOwner)
    )
  );
  db.prepare(
    'INSERT INTO workspaces (id, name, description, owner_email, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(id, (name || 'Untitled Workspace').trim() || 'Untitled Workspace', description || '', normalizedOwner, now, now);
  const roles = memberRoles && typeof memberRoles === 'object' ? memberRoles : {};
  for (const email of members) {
    const role = roles[email] === 'admin' || roles[email] === 'viewer' ? roles[email] : 'editor';
    db.prepare(
      "INSERT OR IGNORE INTO workspace_members (workspace_id, email, status, role, added_at) VALUES (?, ?, 'pending', ?, ?)"
    ).run(id, email, role, now);
  }
  return getWorkspace(id);
}

export function updateWorkspace(id, updates) {
  const current = db.prepare('SELECT * FROM workspaces WHERE id = ?').get(id);
  if (!current) return null;
  const name = updates.name !== undefined ? String(updates.name).trim() : current.name;
  const description =
    updates.description !== undefined ? String(updates.description).trim() : current.description;
  db.prepare('UPDATE workspaces SET name = ?, description = ?, updated_at = ? WHERE id = ?').run(
    name,
    description,
    new Date().toISOString(),
    id
  );
  return getWorkspace(id);
}

export function deleteWorkspace(id) {
  db.prepare('UPDATE documents SET workspace_id = NULL WHERE workspace_id = ?').run(id);
  db.prepare('DELETE FROM workspace_members WHERE workspace_id = ?').run(id);
  db.prepare('DELETE FROM workspaces WHERE id = ?').run(id);
}

export function addWorkspaceMember(id, email, role = 'editor') {
  db.prepare(
    "INSERT OR IGNORE INTO workspace_members (workspace_id, email, status, role, added_at) VALUES (?, ?, 'pending', ?, ?)"
  ).run(id, email.trim().toLowerCase(), role, new Date().toISOString());
  db.prepare('UPDATE workspaces SET updated_at = ? WHERE id = ?').run(new Date().toISOString(), id);
  return getWorkspace(id);
}

export function updateWorkspaceMemberRole(id, email, role) {
  db.prepare('UPDATE workspace_members SET role = ? WHERE workspace_id = ? AND lower(email) = ?').run(
    role,
    id,
    email.trim().toLowerCase()
  );
  db.prepare('UPDATE workspaces SET updated_at = ? WHERE id = ?').run(new Date().toISOString(), id);
  return getWorkspace(id);
}

export function respondToWorkspaceInvite(id, email, action) {
  const normalized = email.trim().toLowerCase();
  const pending = db
    .prepare("SELECT 1 AS x FROM workspace_members WHERE workspace_id = ? AND lower(email) = ? AND status = 'pending'")
    .get(id, normalized);
  if (!pending) return null;
  if (action === 'accept') {
    db.prepare(
      "UPDATE workspace_members SET status = 'accepted' WHERE workspace_id = ? AND lower(email) = ? AND status = 'pending'"
    ).run(id, normalized);
  } else {
    db.prepare(
      "DELETE FROM workspace_members WHERE workspace_id = ? AND lower(email) = ? AND status = 'pending'"
    ).run(id, normalized);
  }
  db.prepare('UPDATE workspaces SET updated_at = ? WHERE id = ?').run(new Date().toISOString(), id);
  return getWorkspace(id);
}

export function listPendingInvites(email) {
  const normalized = email.trim().toLowerCase();
  const invites = [];
  const docRows = db.prepare('SELECT id, title, owner_email FROM documents ORDER BY updated_at DESC').all();
  for (const row of docRows) {
    const share = db
      .prepare("SELECT permission, granted_at, granted_by FROM shares WHERE document_id = ? AND lower(email) = ? AND status = 'pending'")
      .get(row.id, normalized);
    if (share) {
      invites.push({
        kind: 'document',
        id: `doc-invite-${row.id}`,
        docId: row.id,
        title: row.title,
        invitedBy: share.granted_by || row.owner_email,
        invitedAt: share.granted_at,
        permission: share.permission === 'view' ? 'view' : 'edit',
      });
    }
  }
  const wsRows = db
    .prepare(
      "SELECT DISTINCT w.*, m.added_at AS invited_at, m.role AS invited_role FROM workspaces w JOIN workspace_members m ON m.workspace_id = w.id WHERE lower(m.email) = ? AND m.status = 'pending' ORDER BY w.updated_at DESC"
    )
    .all(normalized);
  for (const row of wsRows) {
    invites.push({
      kind: 'workspace',
      id: `ws-invite-${row.id}`,
      workspaceId: row.id,
      name: row.name,
      description: row.description,
      invitedBy: row.owner_email,
      invitedAt: row.invited_at || row.updated_at,
      role: row.invited_role === 'admin' || row.invited_role === 'viewer' ? row.invited_role : 'editor',
    });
  }
  return invites;
}

export function removeWorkspaceMember(id, email) {
  db.prepare('DELETE FROM workspace_members WHERE workspace_id = ? AND lower(email) = ?').run(
    id,
    email.trim().toLowerCase()
  );
  db.prepare('UPDATE workspaces SET updated_at = ? WHERE id = ?').run(new Date().toISOString(), id);
  return getWorkspace(id);
}
