import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  addAttachment,
  canAccess,
  createDocument,
  deleteDocument,
  getAttachment,
  getDocumentWithShares,
  getUser,
  isOwner,
  listAttachments,
  listDocumentsForUser,
  listUsers,
  revokeShare,
  shareDocument,
  updateDocument,
} from './db.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT || 8787);

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '4mb' }));

const ALLOWED_FONTS = new Set(['sans', 'serif', 'mono']);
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

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'ajaia-api', time: new Date().toISOString() });
});

app.get('/api/users', (_req, res) => {
  res.json({ users: listUsers() });
});

app.get('/api/documents', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  res.json({ documents: listDocumentsForUser(user.email) });
});

app.post('/api/documents', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const { title, contentHtml, fontFamily } = req.body ?? {};
  const titleError = title !== undefined ? validateTitle(title) : null;
  if (titleError) return apiError(res, 400, titleError);
  if (fontFamily !== undefined && !ALLOWED_FONTS.has(fontFamily)) {
    return apiError(res, 400, 'fontFamily must be one of: sans, serif, mono.');
  }
  if (contentHtml !== undefined && typeof contentHtml !== 'string') {
    return apiError(res, 400, 'contentHtml must be a string.');
  }
  const doc = createDocument({
    title: title ?? 'Untitled Document',
    contentHtml,
    fontFamily,
    ownerEmail: user.email,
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
  const { title, contentHtml, fontFamily } = req.body ?? {};
  if (title !== undefined) {
    const titleError = validateTitle(title);
    if (titleError) return apiError(res, 400, titleError);
  }
  if (fontFamily !== undefined && !ALLOWED_FONTS.has(fontFamily)) {
    return apiError(res, 400, 'fontFamily must be one of: sans, serif, mono.');
  }
  if (contentHtml !== undefined && typeof contentHtml !== 'string') {
    return apiError(res, 400, 'contentHtml must be a string.');
  }
  const updated = updateDocument(doc.id, { title, contentHtml, fontFamily });
  res.json({ document: updated });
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

app.post('/api/documents/:id/shares', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const doc = getDocumentWithShares(req.params.id);
  if (!doc) return apiError(res, 404, 'Document not found.');
  if (!isOwner(doc, user.email)) {
    return apiError(res, 403, 'Only the document owner can manage sharing.');
  }
  const target = String(req.body?.email || '').trim().toLowerCase();
  if (!EMAIL_RE.test(target)) {
    return apiError(res, 400, 'Please enter a valid email address.');
  }
  if (target === doc.ownerEmail.toLowerCase()) {
    return apiError(res, 400, 'This user already owns the document.');
  }
  const updated = shareDocument(doc.id, target, user.email);
  res.status(201).json({ document: updated });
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

app.get('/api/documents/:id/attachments', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const doc = getDocumentWithShares(req.params.id);
  if (!doc) return apiError(res, 404, 'Document not found.');
  if (!canAccess(doc, user.email)) {
    return apiError(res, 403, 'You do not have access to this document.');
  }
  res.json({ attachments: listAttachments(doc.id) });
});

app.post('/api/documents/:id/attachments', express.raw({ type: '*/*', limit: '10mb' }), (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const doc = getDocumentWithShares(req.params.id);
  if (!doc) return apiError(res, 404, 'Document not found.');
  if (!canAccess(doc, user.email)) {
    return apiError(res, 403, 'You do not have access to this document.');
  }
  const fileName = decodeURIComponent(String(req.header('x-file-name') || '')).trim();
  if (!fileName) return apiError(res, 400, 'Missing X-File-Name header.');
  const content = Buffer.isBuffer(req.body) ? req.body : Buffer.from([]);
  if (!content.length) return apiError(res, 400, 'Attachment body is empty.');
  const attachment = addAttachment({
    documentId: doc.id,
    fileName: fileName.slice(0, 200),
    mimeType: String(req.header('content-type') || 'application/octet-stream'),
    size: content.length,
    content,
    uploadedBy: user.email,
  });
  res.status(201).json({ attachment });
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
