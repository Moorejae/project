import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  addAttachment,
  addWorkspaceMember,
  canAccess,
  canEdit,
  canManageWorkspace,
  canContributeToWorkspace,
  createDocument,
  createWorkspace,
  deleteDocument,
  deleteWorkspace,
  getAttachment,
  getDocumentWithShares,
  getUser,
  getWorkspace,
  isOwner,
  isUserInWorkspace,
  listAttachments,
  listDocumentsForUser,
  listPendingInvites,
  listUsers,
  listWorkspacesForUser,
  removeAttachment,
  removeWorkspaceMember,
  respondToDocumentInvite,
  respondToWorkspaceInvite,
  restoreDocumentVersion,
  revokeShare,
  saveDocumentVersion,
  shareDocument,
  updateDocument,
  updateSharePermission,
  updateWorkspace,
  updateWorkspaceMemberRole,
} from './db.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT || 8787);

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '8mb' }));

const ALLOWED_FONTS = new Set(['sans', 'serif', 'mono']);
const ALLOWED_VISIBILITY = new Set(['private', 'public']);
const ALLOWED_PERMISSIONS = new Set(['edit', 'view']);
const ALLOWED_ROLES = new Set(['admin', 'editor', 'viewer']);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_TITLE = 140;

function apiError(res, status, message) {
  return res.status(status).json({ error: message });
}

function requireUser(req, res) {
  const email = String(req.header('x-user-email') || '').trim().toLowerCase();
  if (!email) {
    apiError(res, 401, 'Missing X-User-Email header.');
    return null;
  }
  const user = getUser(email);
  if (!user) {
    apiError(res, 401, `Unknown workspace user "${email}".`);
    return null;
  }
  return user;
}

function validateTitle(title) {
  if (typeof title !== 'string') return 'Title must be a string.';
  if (!title.trim()) return 'Document title cannot be empty.';
  if (title.trim().length > MAX_TITLE) return `Document title must be ${MAX_TITLE} characters or fewer.`;
  return null;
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

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'ajaia-api', time: new Date().toISOString() });
});

app.get('/api/users', (_req, res) => {
  res.json({ users: listUsers() });
});

// ── Documents ────────────────────────────────────────────────────────────────
app.get('/api/documents', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const docs = listDocumentsForUser(user.email);
  res.json({ documents: docs });
});

app.post('/api/documents', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const { title, contentHtml, fontFamily, visibility, workspaceId, attachments } = req.body ?? {};
  const titleError = title !== undefined ? validateTitle(title) : null;
  if (titleError) return apiError(res, 400, titleError);
  if (fontFamily !== undefined && !ALLOWED_FONTS.has(fontFamily)) {
    return apiError(res, 400, 'fontFamily must be one of: sans, serif, mono.');
  }
  if (visibility !== undefined && !ALLOWED_VISIBILITY.has(visibility)) {
    return apiError(res, 400, 'visibility must be one of: private, public.');
  }
  if (contentHtml !== undefined && typeof contentHtml !== 'string') {
    return apiError(res, 400, 'contentHtml must be a string.');
  }
  if (attachments !== undefined && !Array.isArray(attachments)) {
    return apiError(res, 400, 'attachments must be an array.');
  }
  const doc = createDocument({
    title: title ?? 'Untitled Document',
    contentHtml,
    fontFamily,
    visibility,
    workspaceId,
    ownerEmail: user.email,
    attachments,
  });
  res.status(201).json({ document: doc });
});

app.get('/api/documents/:id', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const doc = getDocumentWithShares(req.params.id);
  if (!doc) return apiError(res, 404, 'Document not found.');
  if (!canAccess(doc, user.email)) {
    return apiError(res, 403, 'You do not have access to this document.');
  }
  res.json({ document: doc });
});

app.patch('/api/documents/:id', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const doc = getDocumentWithShares(req.params.id);
  if (!doc) return apiError(res, 404, 'Document not found.');
  if (!canAccess(doc, user.email)) {
    return apiError(res, 403, 'You do not have access to this document.');
  }
  const { title, contentHtml, fontFamily, visibility, workspaceId, attachments } = req.body ?? {};
  if (title !== undefined) {
    const titleError = validateTitle(title);
    if (titleError) return apiError(res, 400, titleError);
  }
  if (fontFamily !== undefined && !ALLOWED_FONTS.has(fontFamily)) {
    return apiError(res, 400, 'fontFamily must be one of: sans, serif, mono.');
  }
  if (visibility !== undefined && !ALLOWED_VISIBILITY.has(visibility)) {
    return apiError(res, 400, 'visibility must be one of: private, public.');
  }
  if (contentHtml !== undefined && typeof contentHtml !== 'string') {
    return apiError(res, 400, 'contentHtml must be a string.');
  }
  if (attachments !== undefined && !Array.isArray(attachments)) {
    return apiError(res, 400, 'attachments must be an array.');
  }
  try {
    const updated = updateDocument(
      doc.id,
      { title, contentHtml, fontFamily, visibility, workspaceId, attachments },
      user.email
    );
    res.json({ document: updated });
  } catch (err) {
    apiError(res, err.status || 400, err.message || 'Unable to update document.');
  }
});

app.delete('/api/documents/:id', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const doc = getDocumentWithShares(req.params.id);
  if (!doc) return apiError(res, 404, 'Document not found.');
  if (!isOwner(doc, user.email)) {
    return apiError(res, 403, 'Only the document owner can delete this document.');
  }
  deleteDocument(doc.id);
  res.status(204).end();
});

// ── Attachments ──────────────────────────────────────────────────────────────
app.get('/api/documents/:id/attachments', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const doc = getDocumentWithShares(req.params.id);
  if (!doc) return apiError(res, 404, 'Document not found.');
  if (!canAccess(doc, user.email)) {
    return apiError(res, 403, 'You do not have access to this document.');
  }
  res.json({ attachments: doc.attachments });
});

app.post('/api/documents/:id/attachments', express.raw({ type: '*/*', limit: '10mb' }), (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const doc = getDocumentWithShares(req.params.id);
  if (!doc) return apiError(res, 404, 'Document not found.');
  if (!canAccess(doc, user.email)) {
    return apiError(res, 403, 'You do not have access to this document.');
  }
  if (!canEdit(doc, user.email)) {
    return apiError(res, 403, 'You have view-only access to this document.');
  }

  const contentType = String(req.header('content-type') || '');
  let fileName = decodeURIComponent(String(req.header('x-file-name') || '')).trim();
  let mimeType = contentType || 'application/octet-stream';
  let content = Buffer.isBuffer(req.body) ? req.body : Buffer.from([]);

  if (contentType.includes('application/json')) {
    const body = req.body && typeof req.body === 'object' ? req.body : null;
    if (!body) return apiError(res, 400, 'Invalid JSON body.');
    fileName = String(body.name || fileName || '').trim();
    mimeType = String(body.mimeType || mimeType);
    const parsed = parseDataUrl(body.dataUrl);
    if (!parsed) return apiError(res, 400, 'Attachment dataUrl is missing or invalid.');
    content = parsed.buffer;
    if (!mimeType || mimeType === 'application/octet-stream') mimeType = parsed.mimeType;
  }

  if (!fileName) return apiError(res, 400, 'Missing X-File-Name header.');
  if (!content.length) return apiError(res, 400, 'Attachment body is empty.');
  const attachment = addAttachment({
    documentId: doc.id,
    fileName: fileName.slice(0, 200),
    mimeType,
    size: content.length,
    content,
    uploadedBy: user.email,
  });
  res.status(201).json({ attachment, document: getDocumentWithShares(doc.id) });
});

app.delete('/api/documents/:id/attachments/:attachmentId', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const doc = getDocumentWithShares(req.params.id);
  if (!doc) return apiError(res, 404, 'Document not found.');
  if (!canAccess(doc, user.email)) {
    return apiError(res, 403, 'You do not have access to this document.');
  }
  if (!canEdit(doc, user.email)) {
    return apiError(res, 403, 'You have view-only access to this document.');
  }
  removeAttachment(doc.id, req.params.attachmentId);
  res.json({ document: getDocumentWithShares(doc.id) });
});

app.get('/api/attachments/:id', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const attachment = getAttachment(req.params.id);
  if (!attachment) return apiError(res, 404, 'Attachment not found.');
  const doc = getDocumentWithShares(attachment.document_id);
  if (!doc || !canAccess(doc, user.email)) {
    return apiError(res, 403, 'You do not have access to this attachment.');
  }
  res.setHeader('Content-Type', attachment.mime_type);
  res.setHeader('Content-Disposition', `inline; filename="${attachment.file_name.replace(/"/g, '')}"`);
  res.send(Buffer.from(attachment.content));
});

// ── Shares ───────────────────────────────────────────────────────────────────
app.post('/api/documents/:id/shares', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const doc = getDocumentWithShares(req.params.id);
  if (!doc) return apiError(res, 404, 'Document not found.');
  if (!isOwner(doc, user.email)) {
    return apiError(res, 403, 'Only the document owner can manage sharing.');
  }
  const target = String(req.body?.email || '').trim().toLowerCase();
  const permission = ALLOWED_PERMISSIONS.has(req.body?.permission) ? req.body.permission : 'edit';
  if (!EMAIL_RE.test(target)) {
    return apiError(res, 400, 'Please enter a valid email address.');
  }
  if (target === doc.ownerEmail.toLowerCase()) {
    return apiError(res, 400, 'This user already owns the document.');
  }
  const updated = shareDocument(doc.id, target, user.email, permission);
  res.status(201).json({ document: updated });
});

app.patch('/api/documents/:id/shares/:email', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const doc = getDocumentWithShares(req.params.id);
  if (!doc) return apiError(res, 404, 'Document not found.');
  if (!isOwner(doc, user.email)) {
    return apiError(res, 403, 'Only the document owner can change permissions.');
  }
  const permission = ALLOWED_PERMISSIONS.has(req.body?.permission) ? req.body.permission : 'edit';
  const updated = updateSharePermission(doc.id, req.params.email, permission);
  res.json({ document: updated });
});

app.delete('/api/documents/:id/shares/:email', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const doc = getDocumentWithShares(req.params.id);
  if (!doc) return apiError(res, 404, 'Document not found.');
  if (!isOwner(doc, user.email)) {
    return apiError(res, 403, 'Only the document owner can revoke access.');
  }
  const updated = revokeShare(doc.id, req.params.email);
  res.json({ document: updated });
});

app.post('/api/documents/:id/versions', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const doc = getDocumentWithShares(req.params.id);
  if (!doc) return apiError(res, 404, 'Document not found.');
  if (!canAccess(doc, user.email)) {
    return apiError(res, 403, 'You do not have access to this document.');
  }
  if (!canEdit(doc, user.email)) {
    return apiError(res, 403, 'You have view-only access to this document.');
  }
  const updated = saveDocumentVersion(doc.id, user.email, req.body?.note);
  res.status(201).json({ document: updated });
});

app.post('/api/documents/:id/versions/:versionId/restore', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const doc = getDocumentWithShares(req.params.id);
  if (!doc) return apiError(res, 404, 'Document not found.');
  if (!canAccess(doc, user.email)) {
    return apiError(res, 403, 'You do not have access to this document.');
  }
  if (!canEdit(doc, user.email)) {
    return apiError(res, 403, 'You have view-only access to this document.');
  }
  const updated = restoreDocumentVersion(doc.id, req.params.versionId, user.email);
  if (!updated) return apiError(res, 404, 'Version snapshot not found.');
  res.json({ document: updated });
});

app.post('/api/documents/:id/invite', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const doc = getDocumentWithShares(req.params.id);
  if (!doc) return apiError(res, 404, 'Document not found.');
  const action = req.body?.action === 'decline' ? 'decline' : 'accept';
  const updated = respondToDocumentInvite(doc.id, user.email, action);
  if (!updated) return apiError(res, 404, 'Document invitation not found.');
  res.json({ document: updated });
});

// ── Invites ──────────────────────────────────────────────────────────────────
app.get('/api/invites', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  res.json({ invites: listPendingInvites(user.email) });
});

// ── Workspaces ───────────────────────────────────────────────────────────────
app.get('/api/workspaces', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  res.json({ workspaces: listWorkspacesForUser(user.email) });
});

app.post('/api/workspaces', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const { name, description, memberEmails, memberRoles } = req.body ?? {};
  if (typeof name !== 'string' || !name.trim()) {
    return apiError(res, 400, 'Workspace name cannot be empty.');
  }
  const workspace = createWorkspace({
    name,
    description: typeof description === 'string' ? description : '',
    ownerEmail: user.email,
    memberEmails: Array.isArray(memberEmails) ? memberEmails : [],
    memberRoles: memberRoles && typeof memberRoles === 'object' ? memberRoles : {},
  });
  res.status(201).json({ workspace });
});

app.patch('/api/workspaces/:id', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const workspace = getWorkspace(req.params.id);
  if (!workspace) return apiError(res, 404, 'Workspace not found.');
  if (!canManageWorkspace(workspace, user.email)) {
    return apiError(res, 403, 'Only workspace owners and admins can update this workspace.');
  }
  const { name, description } = req.body ?? {};
  if (name !== undefined && (typeof name !== 'string' || !name.trim())) {
    return apiError(res, 400, 'Workspace name cannot be empty.');
  }
  const updated = updateWorkspace(workspace.id, { name, description });
  res.json({ workspace: updated });
});

app.delete('/api/workspaces/:id', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const workspace = getWorkspace(req.params.id);
  if (!workspace) return apiError(res, 404, 'Workspace not found.');
  if (workspace.ownerEmail.toLowerCase() !== user.email.toLowerCase()) {
    return apiError(res, 403, 'Only the workspace owner can delete this workspace.');
  }
  deleteWorkspace(workspace.id);
  res.status(204).end();
});

app.post('/api/workspaces/:id/members', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const workspace = getWorkspace(req.params.id);
  if (!workspace) return apiError(res, 404, 'Workspace not found.');
  if (!canManageWorkspace(workspace, user.email)) {
    return apiError(res, 403, 'Only workspace owners and admins can invite teammates.');
  }
  const target = String(req.body?.email || '').trim().toLowerCase();
  const role = ALLOWED_ROLES.has(req.body?.role) ? req.body.role : 'editor';
  if (!EMAIL_RE.test(target)) {
    return apiError(res, 400, 'Please enter a valid email address.');
  }
  if (target === workspace.ownerEmail.toLowerCase()) {
    return apiError(res, 400, 'This user already owns the workspace.');
  }
  const updated = addWorkspaceMember(workspace.id, target, role);
  res.status(201).json({ workspace: updated });
});

app.patch('/api/workspaces/:id/members/:email', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const workspace = getWorkspace(req.params.id);
  if (!workspace) return apiError(res, 404, 'Workspace not found.');
  if (!canManageWorkspace(workspace, user.email)) {
    return apiError(res, 403, 'Only workspace owners and admins can change member roles.');
  }
  const target = String(req.params.email || '').trim().toLowerCase();
  if (target === workspace.ownerEmail.toLowerCase()) {
    return apiError(res, 400, 'Cannot change the workspace owner role.');
  }
  const role = ALLOWED_ROLES.has(req.body?.role) ? req.body.role : 'editor';
  const updated = updateWorkspaceMemberRole(workspace.id, target, role);
  res.json({ workspace: updated });
});

app.post('/api/workspaces/:id/invite', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const workspace = getWorkspace(req.params.id);
  if (!workspace) return apiError(res, 404, 'Workspace not found.');
  const action = req.body?.action === 'decline' ? 'decline' : 'accept';
  const updated = respondToWorkspaceInvite(workspace.id, user.email, action);
  if (!updated) return apiError(res, 404, 'Workspace invitation not found.');
  res.json({ workspace: updated });
});

app.delete('/api/workspaces/:id/members/:email', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const workspace = getWorkspace(req.params.id);
  if (!workspace) return apiError(res, 404, 'Workspace not found.');
  if (!canManageWorkspace(workspace, user.email)) {
    return apiError(res, 403, 'Only workspace owners and admins can remove members.');
  }
  const updated = removeWorkspaceMember(workspace.id, req.params.email);
  res.json({ workspace: updated });
});

app.use('/api', (_req, res) => apiError(res, 404, 'API route not found.'));

const DIST = path.join(ROOT, 'dist');
if (fs.existsSync(DIST)) {
  app.use(express.static(DIST));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(DIST, 'index.html'));
  });
}

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error.' });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Ajaia API listening on http://localhost:${PORT}`);
});
