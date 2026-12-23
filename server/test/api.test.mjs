import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = 8799;
const BASE = `http://127.0.0.1:${PORT}`;

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ajaia-test-'));
let server;

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(`${BASE}/api/health`);
      if (res.ok) return;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('API server did not start in time');
}

async function call(pathname, { user = 'alice@ajaia.test', method = 'GET', body } = {}) {
  const headers = { 'X-User-Email': user };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${BASE}${pathname}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    // non-json
  }
  return { status: res.status, json, text };
}

test.before(async () => {
  server = spawn(process.execPath, ['server/index.mjs'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(PORT), AJAIA_DATA_DIR: dataDir },
    stdio: 'ignore',
  });
  await waitForServer();
});

test.after(async () => {
  server?.kill();
  await new Promise((resolve) => {
    if (!server || server.exitCode !== null) return resolve();
    const timer = setTimeout(resolve, 1500);
    server.once('exit', () => {
      clearTimeout(timer);
      resolve();
    });
  });
  try {
    fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  } catch {
    // Windows can hold the SQLite file briefly; temp dir cleanup is best-effort.
  }
});

test('health endpoint responds', async () => {
  const res = await call('/api/health');
  assert.equal(res.status, 200);
  assert.equal(res.json.ok, true);
});

test('rejects requests without a valid user header', async () => {
  const res = await call('/api/documents', { user: '' });
  assert.equal(res.status, 401);
});

test('seeded users and documents are returned', async () => {
  const users = await call('/api/users');
  assert.equal(users.status, 200);
  assert.equal(users.json.users.length, 3);

  const docs = await call('/api/documents');
  assert.equal(docs.status, 200);
  assert.ok(docs.json.documents.length >= 2);
  assert.ok(docs.json.documents.some((d) => d.id === 'doc-q1-product-brief'));
});

test('document lifecycle: create, edit, rename, persist, delete', async () => {
  const created = await call('/api/documents', {
    method: 'POST',
    body: { title: '  Test Doc  ', contentHtml: '<p>hello</p>' },
  });
  assert.equal(created.status, 201);
  const id = created.json.document.id;
  assert.equal(created.json.document.title, 'Test Doc');
  assert.equal(created.json.document.ownerEmail, 'alice@ajaia.test');

  const edited = await call(`/api/documents/${id}`, {
    method: 'PATCH',
    body: { title: 'Renamed Doc', contentHtml: '<h1>Hi</h1><p><strong>bold</strong></p>', fontFamily: 'serif' },
  });
  assert.equal(edited.status, 200);
  assert.equal(edited.json.document.title, 'Renamed Doc');
  assert.equal(edited.json.document.fontFamily, 'serif');

  const reopened = await call(`/api/documents/${id}`);
  assert.equal(reopened.status, 200);
  assert.equal(reopened.json.document.contentHtml, '<h1>Hi</h1><p><strong>bold</strong></p>');

  const emptyTitle = await call(`/api/documents/${id}`, { method: 'PATCH', body: { title: '   ' } });
  assert.equal(emptyTitle.status, 400);

  const badFont = await call(`/api/documents/${id}`, { method: 'PATCH', body: { fontFamily: 'comic' } });
  assert.equal(badFont.status, 400);

  const del = await call(`/api/documents/${id}`, { method: 'DELETE' });
  assert.equal(del.status, 204);

  const gone = await call(`/api/documents/${id}`);
  assert.equal(gone.status, 404);
});

test('sharing: grant, access, revoke, owner-only rules', async () => {
  const created = await call('/api/documents', {
    method: 'POST',
    body: { title: 'Share Me', contentHtml: '<p>secret</p>' },
  });
  const id = created.json.document.id;

  const denied = await call(`/api/documents/${id}`, { user: 'bob@ajaia.test' });
  assert.equal(denied.status, 403);

  const shared = await call(`/api/documents/${id}/shares`, {
    method: 'POST',
    body: { email: 'bob@ajaia.test' },
  });
  assert.equal(shared.status, 201);
  assert.ok(shared.json.document.shares.some((s) => s.email === 'bob@ajaia.test'));

  // Sharing creates a pending invitation; Bob must accept it before gaining access.
  const bobInvites = await call('/api/invites', { user: 'bob@ajaia.test' });
  assert.equal(bobInvites.status, 200);
  assert.ok(bobInvites.json.invites.some((i) => i.kind === 'document' && i.docId === id));

  const accepted = await call(`/api/documents/${id}/invite`, {
    user: 'bob@ajaia.test',
    method: 'POST',
    body: { action: 'accept' },
  });
  assert.equal(accepted.status, 200);

  const bobDocs = await call('/api/documents', { user: 'bob@ajaia.test' });
  assert.ok(bobDocs.json.documents.some((d) => d.id === id));

  const bobEdit = await call(`/api/documents/${id}`, {
    user: 'bob@ajaia.test',
    method: 'PATCH',
    body: { contentHtml: '<p>bob was here</p>' },
  });
  assert.equal(bobEdit.status, 200);

  const bobDelete = await call(`/api/documents/${id}`, { user: 'bob@ajaia.test', method: 'DELETE' });
  assert.equal(bobDelete.status, 403);

  const bobShare = await call(`/api/documents/${id}/shares`, {
    user: 'bob@ajaia.test',
    method: 'POST',
    body: { email: 'charlie@ajaia.test' },
  });
  assert.equal(bobShare.status, 403);

  const revoke = await call(`/api/documents/${id}/shares/bob%40ajaia.test`, { method: 'DELETE' });
  assert.equal(revoke.status, 200);
  assert.equal(revoke.json.document.shares.length, 0);

  const afterRevoke = await call(`/api/documents/${id}`, { user: 'bob@ajaia.test' });
  assert.equal(afterRevoke.status, 403);
});

test('attachments: upload, list, download, access control', async () => {
  const created = await call('/api/documents', {
    method: 'POST',
    body: { title: 'With Attachment' },
  });
  const id = created.json.document.id;

  const upload = await fetch(`${BASE}/api/documents/${id}/attachments`, {
    method: 'POST',
    headers: {
      'X-User-Email': 'alice@ajaia.test',
      'X-File-Name': encodeURIComponent('notes.txt'),
      'Content-Type': 'text/plain',
    },
    body: 'attachment body',
  });
  assert.equal(upload.status, 201);
  const { attachment } = await upload.json();
  assert.equal(attachment.fileName, 'notes.txt');

  const list = await call(`/api/documents/${id}/attachments`);
  assert.equal(list.status, 200);
  assert.equal(list.json.attachments.length, 1);

  const download = await fetch(`${BASE}/api/attachments/${attachment.id}`, {
    headers: { 'X-User-Email': 'alice@ajaia.test' },
  });
  assert.equal(download.status, 200);
  assert.equal(await download.text(), 'attachment body');

  const denied = await fetch(`${BASE}/api/attachments/${attachment.id}`, {
    headers: { 'X-User-Email': 'charlie@ajaia.test' },
  });
  assert.equal(denied.status, 403);
});

test('unknown API routes return JSON 404', async () => {
  const res = await call('/api/nope');
  assert.equal(res.status, 404);
  assert.ok(res.json.error);
});
