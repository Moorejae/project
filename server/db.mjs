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
    owner_email TEXT NOT NULL REFERENCES users(email),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS shares (
    document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    email TEXT NOT NULL REFERENCES users(email),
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

  CREATE INDEX IF NOT EXISTS idx_documents_owner ON documents(owner_email);
  CREATE INDEX IF NOT EXISTS idx_shares_email ON shares(email);
  CREATE INDEX IF NOT EXISTS idx_attachments_document ON attachments(document_id);
`);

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
  const twoHoursAgo = iso(2 * 60 * 60 * 1000);

  const insertDoc = db.prepare(
    `INSERT INTO documents (id, title, content_html, font_family, owner_email, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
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
    'alice@ajaia.test',
    threeDaysAgo,
    oneDayAgo
  );

  db.prepare(
    'INSERT INTO shares (document_id, email, granted_at, granted_by) VALUES (?, ?, ?, ?)'
  ).run('doc-q1-product-brief', 'bob@ajaia.test', oneDayAgo, 'alice@ajaia.test');
}

seedIfEmpty();

export function rowToDocument(row, shares = []) {
  return {
    id: row.id,
    title: row.title,
    contentHtml: row.content_html,
    fontFamily: row.font_family,
    ownerEmail: row.owner_email,
    shares,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function getSharesForDocument(documentId) {
  return db
    .prepare(
      'SELECT email, granted_at, granted_by FROM shares WHERE document_id = ? ORDER BY granted_at ASC'
    )
    .all(documentId)
    .map((s) => ({
      email: s.email,
      grantedAt: s.granted_at,
      grantedBy: s.granted_by,
    }));
}

export function getDocumentWithShares(id) {
  const row = db.prepare('SELECT * FROM documents WHERE id = ?').get(id);
  if (!row) return null;
  return rowToDocument(row, getSharesForDocument(id));
}

export function listDocumentsForUser(email) {
  const normalized = email.toLowerCase();
  const rows = db
    .prepare(
      `SELECT DISTINCT d.* FROM documents d
       LEFT JOIN shares s ON s.document_id = d.id
       WHERE lower(d.owner_email) = ? OR lower(s.email) = ?
       ORDER BY d.updated_at DESC`
    )
    .all(normalized, normalized);
  return rows.map((row) => rowToDocument(row, getSharesForDocument(row.id)));
}

export function canAccess(doc, email) {
  const normalized = email.toLowerCase();
  return (
    doc.ownerEmail.toLowerCase() === normalized ||
    doc.shares.some((s) => s.email.toLowerCase() === normalized)
  );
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

export function createDocument({ title, contentHtml, fontFamily, ownerEmail }) {
  const now = new Date().toISOString();
  const id = `doc-${crypto.randomUUID()}`;
  db.prepare(
    `INSERT INTO documents (id, title, content_html, font_family, owner_email, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    (title || 'Untitled Document').trim() || 'Untitled Document',
    contentHtml ?? '<p><br></p>',
    fontFamily ?? 'sans',
    ownerEmail.toLowerCase(),
    now,
    now
  );
  return getDocumentWithShares(id);
}

export function updateDocument(id, updates) {
  const current = db.prepare('SELECT * FROM documents WHERE id = ?').get(id);
  if (!current) return null;
  const title = updates.title !== undefined ? String(updates.title).trim() : current.title;
  const contentHtml =
    updates.contentHtml !== undefined ? updates.contentHtml : current.content_html;
  const fontFamily =
    updates.fontFamily !== undefined ? updates.fontFamily : current.font_family;
  const updatedAt = new Date().toISOString();
  db.prepare(
    'UPDATE documents SET title = ?, content_html = ?, font_family = ?, updated_at = ? WHERE id = ?'
  ).run(title, contentHtml, fontFamily, updatedAt, id);
  return getDocumentWithShares(id);
}

export function deleteDocument(id) {
  db.prepare('DELETE FROM documents WHERE id = ?').run(id);
}

export function shareDocument(id, targetEmail, grantedBy) {
  const normalized = targetEmail.trim().toLowerCase();
  const existing = db
    .prepare('SELECT 1 FROM shares WHERE document_id = ? AND lower(email) = ?')
    .get(id, normalized);
  if (existing) return getDocumentWithShares(id);
  db.prepare(
    'INSERT INTO shares (document_id, email, granted_at, granted_by) VALUES (?, ?, ?, ?)'
  ).run(id, normalized, new Date().toISOString(), grantedBy.toLowerCase());
  db.prepare('UPDATE documents SET updated_at = ? WHERE id = ?').run(
    new Date().toISOString(),
    id
  );
  return getDocumentWithShares(id);
}

export function revokeShare(id, targetEmail) {
  db.prepare('DELETE FROM shares WHERE document_id = ? AND lower(email) = ?').run(
    id,
    targetEmail.trim().toLowerCase()
  );
  db.prepare('UPDATE documents SET updated_at = ? WHERE id = ?').run(
    new Date().toISOString(),
    id
  );
  return getDocumentWithShares(id);
}

export function addAttachment({ documentId, fileName, mimeType, size, content, uploadedBy }) {
  const id = `att-${crypto.randomUUID()}`;
  const uploadedAt = new Date().toISOString();
  db.prepare(
    `INSERT INTO attachments (id, document_id, file_name, mime_type, size, content, uploaded_by, uploaded_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, documentId, fileName, mimeType, size, content, uploadedBy, uploadedAt);
  return {
    id,
    documentId,
    fileName,
    mimeType,
    size,
    uploadedBy,
    uploadedAt,
  };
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
