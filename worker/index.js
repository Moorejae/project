const ALLOWED_FONTS = new Set(['sans', 'serif', 'mono']);
const ALLOWED_VISIBILITY = new Set(['private', 'public']);
const ALLOWED_PERMISSIONS = new Set(['edit', 'view']);
const ALLOWED_ROLES = new Set(['admin', 'editor', 'viewer']);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_TITLE = 140;

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });

const apiError = (status, message) => json({ error: message }, status);

const nowIso = () => new Date().toISOString();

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
  if (isBase64) {
    const binary = atob(raw);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return { mimeType, bytes };
  }
  const decoded = decodeURIComponent(raw);
  const bytes = new TextEncoder().encode(decoded);
  return { mimeType, bytes };
}

function bytesToBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function toUint8Array(content) {
  if (content instanceof ArrayBuffer) return new Uint8Array(content);
  if (ArrayBuffer.isView(content)) {
    return new Uint8Array(content.buffer, content.byteOffset, content.byteLength);
  }
  if (Array.isArray(content)) return new Uint8Array(content);
  if (typeof content === 'string') return new TextEncoder().encode(content);
  return new Uint8Array(0);
}

async function getShares(env, documentId) {
  const { results } = await env.DB.prepare(
    'SELECT email, permission, status, granted_at, granted_by FROM shares WHERE document_id = ? ORDER BY granted_at ASC'
  )
    .bind(documentId)
    .all();
  return results.map((s) => ({
    email: s.email,
    permission: s.permission === 'view' ? 'view' : 'edit',
    status: s.status === 'pending' || s.status === 'declined' ? s.status : 'accepted',
    grantedAt: s.granted_at,
    grantedBy: s.granted_by,
  }));
}

async function getVersions(env, documentId) {
  const { results } = await env.DB.prepare(
    'SELECT id, title, content_html, font_family, saved_at, saved_by, note FROM document_versions WHERE document_id = ? ORDER BY saved_at DESC LIMIT 25'
  )
    .bind(documentId)
    .all();
  return results.map((v) => ({
    id: v.id,
    title: v.title,
    contentHtml: v.content_html,
    fontFamily: v.font_family,
    savedAt: v.saved_at,
    savedBy: v.saved_by,
    note: v.note,
  }));
}

async function getAttachments(env, documentId) {
  const { results } = await env.DB.prepare(
    'SELECT id, file_name, mime_type, size, content, uploaded_by, uploaded_at FROM attachments WHERE document_id = ? ORDER BY uploaded_at ASC'
  )
    .bind(documentId)
    .all();
  return results.map((a) => ({
    id: a.id,
    name: a.file_name,
    mimeType: a.mime_type,
    size: a.size,
    dataUrl: `data:${a.mime_type};base64,${bytesToBase64(toUint8Array(a.content))}`,
    uploadedAt: a.uploaded_at,
    uploadedBy: a.uploaded_by,
  }));
}

async function rowToDocument(env, row) {
  return {
    id: row.id,
    title: row.title,
    contentHtml: row.content_html,
    fontFamily: row.font_family,
    visibility: row.visibility === 'public' ? 'public' : 'private',
    workspaceId: row.workspace_id || null,
    attachments: await getAttachments(env, row.id),
    versions: await getVersions(env, row.id),
    ownerEmail: row.owner_email,
    shares: await getShares(env, row.id),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function getDocument(env, id) {
  const row = await env.DB.prepare('SELECT * FROM documents WHERE id = ?').bind(id).first();
  if (!row) return null;
  return rowToDocument(env, row);
}

async function getWorkspace(env, id) {
  if (!id) return null;
  const row = await env.DB.prepare('SELECT * FROM workspaces WHERE id = ?').bind(id).first();
  if (!row) return null;
  const { results } = await env.DB.prepare(
    'SELECT email, status, role FROM workspace_members WHERE workspace_id = ? ORDER BY added_at ASC'
  )
    .bind(id)
    .all();
  const accepted = results.filter((m) => m.status !== 'pending');
  const pending = results.filter((m) => m.status === 'pending');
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

async function getWorkspaceByDocument(env, doc) {
  if (!doc.workspaceId) return null;
  return getWorkspace(env, doc.workspaceId);
}

async function listWorkspacesForUser(env, email) {
  const normalized = email.toLowerCase();
  const { results } = await env.DB.prepare(
    `SELECT DISTINCT w.* FROM workspaces w
     LEFT JOIN workspace_members m ON m.workspace_id = w.id
     WHERE lower(w.owner_email) = ? OR lower(m.email) = ?
     ORDER BY w.updated_at DESC`
  )
    .bind(normalized, normalized)
    .all();
  const workspaces = [];
  for (const row of results) {
    workspaces.push(await getWorkspace(env, row.id));
  }
  return workspaces;
}

function getUserWorkspaceRole(workspace, email) {
  if (!workspace) return 'none';
  const normalized = email.toLowerCase();
  if (workspace.ownerEmail.toLowerCase() === normalized) return 'owner';
  if (!workspace.memberEmails.some((m) => m.toLowerCase() === normalized)) return 'none';
  const roleMap = workspace.memberRoles ?? {};
  const key = Object.keys(roleMap).find((k) => k.toLowerCase() === normalized);
  const role = key ? roleMap[key] : undefined;
  return role === 'admin' || role === 'viewer' ? role : 'editor';
}

function isUserInWorkspace(workspace, email) {
  return getUserWorkspaceRole(workspace, email) !== 'none';
}

function canManageWorkspace(workspace, email) {
  const role = getUserWorkspaceRole(workspace, email);
  return role === 'owner' || role === 'admin';
}

function canContributeToWorkspace(workspace, email) {
  const role = getUserWorkspaceRole(workspace, email);
  return role === 'owner' || role === 'admin' || role === 'editor';
}

async function getUserDocumentPermission(env, doc, email) {
  const normalized = email.toLowerCase();
  if (doc.ownerEmail.toLowerCase() === normalized) return 'owner';

  const share = doc.shares.find((s) => s.email.toLowerCase() === normalized);
  if (share && (share.status ?? 'accepted') === 'accepted') {
    return share.permission === 'view' ? 'view' : 'edit';
  }

  if (doc.workspaceId) {
    const workspace = await getWorkspaceByDocument(env, doc);
    if (workspace && workspace.id === doc.workspaceId && canContributeToWorkspace(workspace, normalized)) {
      return 'edit';
    }
  }

  if (doc.visibility === 'public') return 'view';

  return 'none';
}

async function canAccessDocument(env, doc, email) {
  return (await getUserDocumentPermission(env, doc, email)) !== 'none';
}

async function canEditDocument(env, doc, email) {
  const permission = await getUserDocumentPermission(env, doc, email);
  return permission === 'owner' || permission === 'edit';
}

const isOwner = (doc, email) => doc.ownerEmail.toLowerCase() === email.toLowerCase();

async function requireUser(request, env) {
  const email = (request.headers.get('x-user-email') || '').trim().toLowerCase();
  if (!email) return { error: apiError(401, 'Missing X-User-Email header.') };
  const user = await env.DB.prepare('SELECT email, name, initials, color, role FROM users WHERE lower(email) = ?')
    .bind(email)
    .first();
  if (!user) return { error: apiError(401, `Unknown workspace user "${email}".`) };
  return { user };
}

async function handleApi(request, env, url) {
  const { pathname } = url;
  const method = request.method;

  if (pathname === '/api/health' && method === 'GET') {
    return json({ ok: true, service: 'ajaia-api', time: nowIso() });
  }

  if (pathname === '/api/users' && method === 'GET') {
    const { results } = await env.DB.prepare('SELECT email, name, initials, color, role FROM users ORDER BY email').all();
    return json({ users: results });
  }

  // ── Documents ────────────────────────────────────────────────────────────
  if (pathname === '/api/documents' && method === 'GET') {
    const auth = await requireUser(request, env);
    if (auth.error) return auth.error;
    const email = auth.user.email.toLowerCase();
    const { results } = await env.DB.prepare('SELECT * FROM documents ORDER BY updated_at DESC').all();
    const documents = [];
    for (const row of results) {
      const doc = await rowToDocument(env, row);
      const permission = await getUserDocumentPermission(env, doc, email);
      if (permission !== 'none') documents.push(doc);
    }
    return json({ documents });
  }

  if (pathname === '/api/documents' && method === 'POST') {
    const auth = await requireUser(request, env);
    if (auth.error) return auth.error;
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') return apiError(400, 'Invalid JSON body.');
    const { title, contentHtml, fontFamily, visibility, workspaceId, attachments } = body;
    if (title !== undefined) {
      const err = validateTitle(title);
      if (err) return apiError(400, err);
    }
    if (fontFamily !== undefined && !ALLOWED_FONTS.has(fontFamily)) {
      return apiError(400, 'fontFamily must be one of: sans, serif, mono.');
    }
    if (visibility !== undefined && !ALLOWED_VISIBILITY.has(visibility)) {
      return apiError(400, 'visibility must be one of: private, public.');
    }
    if (contentHtml !== undefined && typeof contentHtml !== 'string') {
      return apiError(400, 'contentHtml must be a string.');
    }
    if (attachments !== undefined && !Array.isArray(attachments)) {
      return apiError(400, 'attachments must be an array.');
    }
    const id = `doc-${crypto.randomUUID()}`;
    const now = nowIso();
    await env.DB.prepare(
      `INSERT INTO documents (id, title, content_html, font_family, visibility, workspace_id, owner_email, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        id,
        (title ?? 'Untitled Document').trim() || 'Untitled Document',
        contentHtml ?? '<p><br></p>',
        fontFamily ?? 'sans',
        visibility ?? 'private',
        workspaceId ?? null,
        auth.user.email.toLowerCase(),
        now,
        now
      )
      .run();
    if (Array.isArray(attachments)) {
      for (const attachment of attachments) {
        const parsed = parseDataUrl(attachment?.dataUrl);
        if (!parsed) continue;
        await env.DB.prepare(
          `INSERT INTO attachments (id, document_id, file_name, mime_type, size, content, uploaded_by, uploaded_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
          .bind(
            `att-${crypto.randomUUID()}`,
            id,
            String(attachment.name || 'attachment').slice(0, 200),
            attachment.mimeType || parsed.mimeType,
            parsed.bytes.byteLength,
            parsed.bytes,
            auth.user.email.toLowerCase(),
            now
          )
          .run();
      }
    }
    return json({ document: await getDocument(env, id) }, 201);
  }

  const docMatch = pathname.match(/^\/api\/documents\/([^/]+)$/);
  if (docMatch) {
    const id = decodeURIComponent(docMatch[1]);
    const auth = await requireUser(request, env);
    if (auth.error) return auth.error;
    const doc = await getDocument(env, id);
    if (!doc) return apiError(404, 'Document not found.');
    if (!(await canAccessDocument(env, doc, auth.user.email))) {
      return apiError(403, 'You do not have access to this document.');
    }

    if (method === 'GET') return json({ document: doc });

    if (method === 'PATCH') {
      if (!(await canEditDocument(env, doc, auth.user.email))) {
        return apiError(403, 'You have view-only access to this document.');
      }
      const body = await request.json().catch(() => null);
      if (!body || typeof body !== 'object') return apiError(400, 'Invalid JSON body.');
      const { title, contentHtml, fontFamily, visibility, workspaceId, attachments } = body;
      if (title !== undefined) {
        const err = validateTitle(title);
        if (err) return apiError(400, err);
      }
      if (fontFamily !== undefined && !ALLOWED_FONTS.has(fontFamily)) {
        return apiError(400, 'fontFamily must be one of: sans, serif, mono.');
      }
      if (visibility !== undefined && !ALLOWED_VISIBILITY.has(visibility)) {
        return apiError(400, 'visibility must be one of: private, public.');
      }
      if (visibility !== undefined && !isOwner(doc, auth.user.email)) {
        return apiError(403, 'Only the document owner can change visibility.');
      }
      if (contentHtml !== undefined && typeof contentHtml !== 'string') {
        return apiError(400, 'contentHtml must be a string.');
      }
      if (attachments !== undefined && !Array.isArray(attachments)) {
        return apiError(400, 'attachments must be an array.');
      }
      await env.DB.prepare(
        `UPDATE documents SET title = ?, content_html = ?, font_family = ?, visibility = ?, workspace_id = ?, updated_at = ?
         WHERE id = ?`
      )
        .bind(
          title !== undefined ? title.trim() : doc.title,
          contentHtml !== undefined ? contentHtml : doc.contentHtml,
          fontFamily !== undefined ? fontFamily : doc.fontFamily,
          visibility !== undefined ? visibility : doc.visibility,
          workspaceId !== undefined ? workspaceId : doc.workspaceId,
          nowIso(),
          id
        )
        .run();
      if (Array.isArray(attachments)) {
        await env.DB.prepare('DELETE FROM attachments WHERE document_id = ?').bind(id).run();
        for (const attachment of attachments) {
          const parsed = parseDataUrl(attachment?.dataUrl);
          if (!parsed) continue;
          await env.DB.prepare(
            `INSERT INTO attachments (id, document_id, file_name, mime_type, size, content, uploaded_by, uploaded_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
          )
            .bind(
              attachment.id || `att-${crypto.randomUUID()}`,
              id,
              String(attachment.name || 'attachment').slice(0, 200),
              attachment.mimeType || parsed.mimeType,
              parsed.bytes.byteLength,
              parsed.bytes,
              attachment.uploadedBy || auth.user.email.toLowerCase(),
              attachment.uploadedAt || nowIso()
            )
            .run();
        }
      }
      return json({ document: await getDocument(env, id) });
    }

    if (method === 'DELETE') {
      if (!isOwner(doc, auth.user.email)) {
        return apiError(403, 'Only the document owner can delete this document.');
      }
      await env.DB.prepare('DELETE FROM attachments WHERE document_id = ?').bind(id).run();
      await env.DB.prepare('DELETE FROM shares WHERE document_id = ?').bind(id).run();
      await env.DB.prepare('DELETE FROM documents WHERE id = ?').bind(id).run();
      return new Response(null, { status: 204 });
    }
  }

  // ── Attachments ──────────────────────────────────────────────────────────
  const attachMatch = pathname.match(/^\/api\/documents\/([^/]+)\/attachments$/);
  if (attachMatch) {
    const id = decodeURIComponent(attachMatch[1]);
    const auth = await requireUser(request, env);
    if (auth.error) return auth.error;
    const doc = await getDocument(env, id);
    if (!doc) return apiError(404, 'Document not found.');
    if (!(await canAccessDocument(env, doc, auth.user.email))) {
      return apiError(403, 'You do not have access to this document.');
    }

    if (method === 'GET') {
      return json({ attachments: doc.attachments });
    }

    if (method === 'POST') {
      if (!(await canEditDocument(env, doc, auth.user.email))) {
        return apiError(403, 'You have view-only access to this document.');
      }
      const contentType = request.headers.get('content-type') || '';
      let fileName = decodeURIComponent(request.headers.get('x-file-name') || '').trim();
      let mimeType = contentType || 'application/octet-stream';
      let size = 0;
      let bytes;

      if (contentType.includes('application/json')) {
        const body = await request.json().catch(() => null);
        if (!body || typeof body !== 'object') return apiError(400, 'Invalid JSON body.');
        fileName = String(body.name || fileName || '').trim();
        mimeType = String(body.mimeType || mimeType);
        const parsed = parseDataUrl(body.dataUrl);
        if (!parsed) return apiError(400, 'Attachment dataUrl is missing or invalid.');
        bytes = parsed.bytes;
        if (!mimeType || mimeType === 'application/octet-stream') mimeType = parsed.mimeType;
        size = bytes.byteLength;
      } else {
        const buffer = await request.arrayBuffer();
        bytes = new Uint8Array(buffer);
        size = bytes.byteLength;
      }

      if (!fileName) return apiError(400, 'Missing X-File-Name header.');
      if (!size) return apiError(400, 'Attachment body is empty.');
      const attachmentId = `att-${crypto.randomUUID()}`;
      const uploadedAt = nowIso();
      await env.DB.prepare(
        `INSERT INTO attachments (id, document_id, file_name, mime_type, size, content, uploaded_by, uploaded_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(attachmentId, id, fileName.slice(0, 200), mimeType, size, bytes, auth.user.email.toLowerCase(), uploadedAt)
        .run();
      await env.DB.prepare('UPDATE documents SET updated_at = ? WHERE id = ?').bind(uploadedAt, id).run();
      return json(
        {
          attachment: {
            id: attachmentId,
            name: fileName.slice(0, 200),
            mimeType,
            size,
            dataUrl: `data:${mimeType};base64,${bytesToBase64(bytes)}`,
            uploadedAt,
            uploadedBy: auth.user.email.toLowerCase(),
          },
          document: await getDocument(env, id),
        },
        201
      );
    }
  }

  const attMatch = pathname.match(/^\/api\/documents\/([^/]+)\/attachments\/([^/]+)$/);
  if (attMatch && method === 'DELETE') {
    const id = decodeURIComponent(attMatch[1]);
    const attachmentId = decodeURIComponent(attMatch[2]);
    const auth = await requireUser(request, env);
    if (auth.error) return auth.error;
    const doc = await getDocument(env, id);
    if (!doc) return apiError(404, 'Document not found.');
    if (!(await canEditDocument(env, doc, auth.user.email))) {
      return apiError(403, 'You have view-only access to this document.');
    }
    await env.DB.prepare('DELETE FROM attachments WHERE id = ? AND document_id = ?').bind(attachmentId, id).run();
    await env.DB.prepare('UPDATE documents SET updated_at = ? WHERE id = ?').bind(nowIso(), id).run();
    return json({ document: await getDocument(env, id) });
  }

  const attGetMatch = pathname.match(/^\/api\/attachments\/([^/]+)$/);
  if (attGetMatch && method === 'GET') {
    const auth = await requireUser(request, env);
    if (auth.error) return auth.error;
    const attachment = await env.DB.prepare('SELECT * FROM attachments WHERE id = ?').bind(attGetMatch[1]).first();
    if (!attachment) return apiError(404, 'Attachment not found.');
    const doc = await getDocument(env, attachment.document_id);
    if (!doc || !(await canAccessDocument(env, doc, auth.user.email))) {
      return apiError(403, 'You do not have access to this attachment.');
    }
    const bytes = toUint8Array(attachment.content);
    return new Response(bytes, {
      headers: {
        'content-type': attachment.mime_type,
        'content-length': String(bytes.byteLength),
        'content-disposition': `inline; filename="${String(attachment.file_name).replace(/"/g, '')}"`,
      },
    });
  }

  // ── Shares ───────────────────────────────────────────────────────────────
  const sharesMatch = pathname.match(/^\/api\/documents\/([^/]+)\/shares$/);
  if (sharesMatch && method === 'POST') {
    const id = decodeURIComponent(sharesMatch[1]);
    const auth = await requireUser(request, env);
    if (auth.error) return auth.error;
    const doc = await getDocument(env, id);
    if (!doc) return apiError(404, 'Document not found.');
    if (!isOwner(doc, auth.user.email)) {
      return apiError(403, 'Only the document owner can manage sharing.');
    }
    const body = await request.json().catch(() => null);
    const target = String(body?.email || '').trim().toLowerCase();
    const permission = ALLOWED_PERMISSIONS.has(body?.permission) ? body.permission : 'edit';
    if (!EMAIL_RE.test(target)) return apiError(400, 'Please enter a valid email address.');
    if (target === doc.ownerEmail.toLowerCase()) {
      return apiError(400, 'This user already owns the document.');
    }
    const existing = await env.DB.prepare('SELECT status FROM shares WHERE document_id = ? AND lower(email) = ?')
      .bind(id, target)
      .first();
    if (existing) {
      await env.DB.prepare(
        "UPDATE shares SET permission = ?, status = CASE WHEN status = 'declined' THEN 'pending' ELSE status END WHERE document_id = ? AND lower(email) = ?"
      )
        .bind(permission, id, target)
        .run();
    } else {
      await env.DB.prepare(
        "INSERT INTO shares (document_id, email, permission, status, granted_at, granted_by) VALUES (?, ?, ?, 'pending', ?, ?)"
      )
        .bind(id, target, permission, nowIso(), auth.user.email.toLowerCase())
        .run();
    }
    await env.DB.prepare('UPDATE documents SET updated_at = ? WHERE id = ?').bind(nowIso(), id).run();
    return json({ document: await getDocument(env, id) }, 201);
  }

  const inviteDocMatch = pathname.match(/^\/api\/documents\/([^/]+)\/invite$/);
  if (inviteDocMatch && method === 'POST') {
    const id = decodeURIComponent(inviteDocMatch[1]);
    const auth = await requireUser(request, env);
    if (auth.error) return auth.error;
    const doc = await getDocument(env, id);
    if (!doc) return apiError(404, 'Document not found.');
    const body = await request.json().catch(() => null);
    const action = body?.action === 'decline' ? 'decline' : 'accept';
    const email = auth.user.email.toLowerCase();
    const share = doc.shares.find((s) => s.email.toLowerCase() === email && s.status === 'pending');
    if (!share) return apiError(404, 'Document invitation not found.');
    await env.DB.prepare(
      "UPDATE shares SET status = ? WHERE document_id = ? AND lower(email) = ? AND status = 'pending'"
    )
      .bind(action === 'accept' ? 'accepted' : 'declined', id, email)
      .run();
    await env.DB.prepare('UPDATE documents SET updated_at = ? WHERE id = ?').bind(nowIso(), id).run();
    return json({ document: await getDocument(env, id) });
  }

  const permMatch = pathname.match(/^\/api\/documents\/([^/]+)\/shares\/([^/]+)$/);
  if (permMatch && method === 'PATCH') {
    const id = decodeURIComponent(permMatch[1]);
    const target = decodeURIComponent(permMatch[2]).trim().toLowerCase();
    const auth = await requireUser(request, env);
    if (auth.error) return auth.error;
    const doc = await getDocument(env, id);
    if (!doc) return apiError(404, 'Document not found.');
    if (!isOwner(doc, auth.user.email)) {
      return apiError(403, 'Only the document owner can change permissions.');
    }
    const body = await request.json().catch(() => null);
    const permission = ALLOWED_PERMISSIONS.has(body?.permission) ? body.permission : 'edit';
    await env.DB.prepare('UPDATE shares SET permission = ? WHERE document_id = ? AND lower(email) = ?')
      .bind(permission, id, target)
      .run();
    await env.DB.prepare('UPDATE documents SET updated_at = ? WHERE id = ?').bind(nowIso(), id).run();
    return json({ document: await getDocument(env, id) });
  }

  const revokeMatch = pathname.match(/^\/api\/documents\/([^/]+)\/shares\/(.+)$/);
  if (revokeMatch && method === 'DELETE') {
    const id = decodeURIComponent(revokeMatch[1]);
    const target = decodeURIComponent(revokeMatch[2]).trim().toLowerCase();
    const auth = await requireUser(request, env);
    if (auth.error) return auth.error;
    const doc = await getDocument(env, id);
    if (!doc) return apiError(404, 'Document not found.');
    if (!isOwner(doc, auth.user.email)) {
      return apiError(403, 'Only the document owner can revoke access.');
    }
    await env.DB.prepare('DELETE FROM shares WHERE document_id = ? AND lower(email) = ?').bind(id, target).run();
    await env.DB.prepare('UPDATE documents SET updated_at = ? WHERE id = ?').bind(nowIso(), id).run();
    return json({ document: await getDocument(env, id) });
  }

  // ── Document versions ────────────────────────────────────────────────────
  const versionsMatch = pathname.match(/^\/api\/documents\/([^/]+)\/versions$/);
  if (versionsMatch && method === 'POST') {
    const id = decodeURIComponent(versionsMatch[1]);
    const auth = await requireUser(request, env);
    if (auth.error) return auth.error;
    const doc = await getDocument(env, id);
    if (!doc) return apiError(404, 'Document not found.');
    if (!(await canEditDocument(env, doc, auth.user.email))) {
      return apiError(403, 'You have view-only access to this document.');
    }
    const body = await request.json().catch(() => null);
    const note = String(body?.note || '').trim() || 'Saved checkpoint';
    const versionId = `ver-${crypto.randomUUID()}`;
    const savedAt = nowIso();
    await env.DB.prepare(
      `INSERT INTO document_versions (id, document_id, title, content_html, font_family, saved_at, saved_by, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(versionId, id, doc.title, doc.contentHtml, doc.fontFamily || 'sans', savedAt, auth.user.email.toLowerCase(), note)
      .run();
    await env.DB.prepare('UPDATE documents SET updated_at = ? WHERE id = ?').bind(savedAt, id).run();
    return json({ document: await getDocument(env, id) }, 201);
  }

  const restoreMatch = pathname.match(/^\/api\/documents\/([^/]+)\/versions\/([^/]+)\/restore$/);
  if (restoreMatch && method === 'POST') {
    const id = decodeURIComponent(restoreMatch[1]);
    const versionId = decodeURIComponent(restoreMatch[2]);
    const auth = await requireUser(request, env);
    if (auth.error) return auth.error;
    const doc = await getDocument(env, id);
    if (!doc) return apiError(404, 'Document not found.');
    if (!(await canEditDocument(env, doc, auth.user.email))) {
      return apiError(403, 'You have view-only access to this document.');
    }
    const target = (doc.versions ?? []).find((v) => v.id === versionId);
    if (!target) return apiError(404, 'Version snapshot not found.');
    const now = nowIso();
    await env.DB.prepare(
      `INSERT INTO document_versions (id, document_id, title, content_html, font_family, saved_at, saved_by, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        `ver-${crypto.randomUUID()}`,
        id,
        doc.title,
        doc.contentHtml,
        doc.fontFamily || 'sans',
        now,
        auth.user.email.toLowerCase(),
        'Before restore'
      )
      .run();
    await env.DB.prepare(
      'UPDATE documents SET title = ?, content_html = ?, font_family = ?, updated_at = ? WHERE id = ?'
    )
      .bind(target.title, target.contentHtml, target.fontFamily || 'sans', now, id)
      .run();
    return json({ document: await getDocument(env, id) });
  }

  // ── Invites ──────────────────────────────────────────────────────────────
  if (pathname === '/api/invites' && method === 'GET') {
    const auth = await requireUser(request, env);
    if (auth.error) return auth.error;
    const email = auth.user.email.toLowerCase();
    const invites = [];

    const { results: docRows } = await env.DB.prepare('SELECT id, title, owner_email FROM documents ORDER BY updated_at DESC').all();
    for (const row of docRows) {
      const shares = await getShares(env, row.id);
      const share = shares.find((s) => s.email.toLowerCase() === email && s.status === 'pending');
      if (share) {
        invites.push({
          kind: 'document',
          id: `doc-invite-${row.id}`,
          docId: row.id,
          title: row.title,
          invitedBy: share.grantedBy || row.owner_email,
          invitedAt: share.grantedAt,
          permission: share.permission === 'view' ? 'view' : 'edit',
        });
      }
    }

    const { results: wsRows } = await env.DB.prepare(
      "SELECT DISTINCT w.* FROM workspaces w JOIN workspace_members m ON m.workspace_id = w.id WHERE lower(m.email) = ? AND m.status = 'pending' ORDER BY w.updated_at DESC"
    )
      .bind(email)
      .all();
    for (const row of wsRows) {
      const added = await env.DB.prepare(
        "SELECT added_at, role FROM workspace_members WHERE workspace_id = ? AND lower(email) = ? AND status = 'pending'"
      )
        .bind(row.id, email)
        .first();
      invites.push({
        kind: 'workspace',
        id: `ws-invite-${row.id}`,
        workspaceId: row.id,
        name: row.name,
        description: row.description,
        invitedBy: row.owner_email,
        invitedAt: added?.added_at || row.updated_at,
        role: added?.role === 'admin' || added?.role === 'viewer' ? added.role : 'editor',
      });
    }

    return json({ invites });
  }

  // ── Workspaces ───────────────────────────────────────────────────────────
  if (pathname === '/api/workspaces' && method === 'GET') {
    const auth = await requireUser(request, env);
    if (auth.error) return auth.error;
    return json({ workspaces: await listWorkspacesForUser(env, auth.user.email) });
  }

  if (pathname === '/api/workspaces' && method === 'POST') {
    const auth = await requireUser(request, env);
    if (auth.error) return auth.error;
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') return apiError(400, 'Invalid JSON body.');
    const name = String(body.name || '').trim();
    if (!name) return apiError(400, 'Workspace name cannot be empty.');
    const ownerEmail = auth.user.email.toLowerCase();
    const memberEmails = Array.from(
      new Set(
        (Array.isArray(body.memberEmails) ? body.memberEmails : [])
          .map((e) => String(e).trim().toLowerCase())
          .filter((e) => e && e !== ownerEmail)
      )
    );
    const id = `ws-${crypto.randomUUID()}`;
    const now = nowIso();
    await env.DB.prepare(
      'INSERT INTO workspaces (id, name, description, owner_email, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
    )
      .bind(id, name, String(body.description || '').trim(), ownerEmail, now, now)
      .run();
    const memberRoles = body.memberRoles && typeof body.memberRoles === 'object' ? body.memberRoles : {};
    for (const email of memberEmails) {
      const role = ALLOWED_ROLES.has(memberRoles[email]) ? memberRoles[email] : 'editor';
      await env.DB.prepare(
        "INSERT OR IGNORE INTO workspace_members (workspace_id, email, status, role, added_at) VALUES (?, ?, 'pending', ?, ?)"
      )
        .bind(id, email, role, now)
        .run();
    }
    return json({ workspace: await getWorkspace(env, id) }, 201);
  }

  const wsMatch = pathname.match(/^\/api\/workspaces\/([^/]+)$/);
  if (wsMatch) {
    const id = decodeURIComponent(wsMatch[1]);
    const auth = await requireUser(request, env);
    if (auth.error) return auth.error;
    const workspace = await getWorkspace(env, id);
    if (!workspace) return apiError(404, 'Workspace not found.');
    if (!isUserInWorkspace(workspace, auth.user.email)) {
      return apiError(403, 'You do not have access to this workspace.');
    }

    if (method === 'PATCH') {
      if (!canManageWorkspace(workspace, auth.user.email)) {
        return apiError(403, 'Only workspace owners and admins can update this workspace.');
      }
      const body = await request.json().catch(() => null);
      if (!body || typeof body !== 'object') return apiError(400, 'Invalid JSON body.');
      const name = body.name !== undefined ? String(body.name).trim() : workspace.name;
      if (!name) return apiError(400, 'Workspace name cannot be empty.');
      const description =
        body.description !== undefined ? String(body.description).trim() : workspace.description;
      await env.DB.prepare('UPDATE workspaces SET name = ?, description = ?, updated_at = ? WHERE id = ?')
        .bind(name, description, nowIso(), id)
        .run();
      return json({ workspace: await getWorkspace(env, id) });
    }

    if (method === 'DELETE') {
      if (workspace.ownerEmail.toLowerCase() !== auth.user.email.toLowerCase()) {
        return apiError(403, 'Only the workspace owner can delete this workspace.');
      }
      await env.DB.prepare('UPDATE documents SET workspace_id = NULL WHERE workspace_id = ?').bind(id).run();
      await env.DB.prepare('DELETE FROM workspace_members WHERE workspace_id = ?').bind(id).run();
      await env.DB.prepare('DELETE FROM workspaces WHERE id = ?').bind(id).run();
      return new Response(null, { status: 204 });
    }
  }

  const wsMembersMatch = pathname.match(/^\/api\/workspaces\/([^/]+)\/members$/);
  if (wsMembersMatch && method === 'POST') {
    const id = decodeURIComponent(wsMembersMatch[1]);
    const auth = await requireUser(request, env);
    if (auth.error) return auth.error;
    const workspace = await getWorkspace(env, id);
    if (!workspace) return apiError(404, 'Workspace not found.');
    if (!canManageWorkspace(workspace, auth.user.email)) {
      return apiError(403, 'Only workspace owners and admins can invite teammates.');
    }
    const body = await request.json().catch(() => null);
    const target = String(body?.email || '').trim().toLowerCase();
    const role = ALLOWED_ROLES.has(body?.role) ? body.role : 'editor';
    if (!EMAIL_RE.test(target)) return apiError(400, 'Please enter a valid email address.');
    if (target === workspace.ownerEmail.toLowerCase()) {
      return apiError(400, 'This user already owns the workspace.');
    }
    await env.DB.prepare(
      "INSERT OR IGNORE INTO workspace_members (workspace_id, email, status, role, added_at) VALUES (?, ?, 'pending', ?, ?)"
    )
      .bind(id, target, role, nowIso())
      .run();
    await env.DB.prepare('UPDATE workspaces SET updated_at = ? WHERE id = ?').bind(nowIso(), id).run();
    return json({ workspace: await getWorkspace(env, id) }, 201);
  }

  const inviteWsMatch = pathname.match(/^\/api\/workspaces\/([^/]+)\/invite$/);
  if (inviteWsMatch && method === 'POST') {
    const id = decodeURIComponent(inviteWsMatch[1]);
    const auth = await requireUser(request, env);
    if (auth.error) return auth.error;
    const workspace = await getWorkspace(env, id);
    if (!workspace) return apiError(404, 'Workspace not found.');
    const body = await request.json().catch(() => null);
    const action = body?.action === 'decline' ? 'decline' : 'accept';
    const email = auth.user.email.toLowerCase();
    const pending = (workspace.pendingMemberEmails ?? []).some((m) => m.toLowerCase() === email);
    if (!pending) return apiError(404, 'Workspace invitation not found.');
    if (action === 'accept') {
      await env.DB.prepare(
        "UPDATE workspace_members SET status = 'accepted' WHERE workspace_id = ? AND lower(email) = ? AND status = 'pending'"
      )
        .bind(id, email)
        .run();
    } else {
      await env.DB.prepare(
        "DELETE FROM workspace_members WHERE workspace_id = ? AND lower(email) = ? AND status = 'pending'"
      )
        .bind(id, email)
        .run();
    }
    await env.DB.prepare('UPDATE workspaces SET updated_at = ? WHERE id = ?').bind(nowIso(), id).run();
    return json({ workspace: await getWorkspace(env, id) });
  }

  const wsMemberMatch = pathname.match(/^\/api\/workspaces\/([^/]+)\/members\/(.+)$/);
  if (wsMemberMatch && method === 'PATCH') {
    const id = decodeURIComponent(wsMemberMatch[1]);
    const target = decodeURIComponent(wsMemberMatch[2]).trim().toLowerCase();
    const auth = await requireUser(request, env);
    if (auth.error) return auth.error;
    const workspace = await getWorkspace(env, id);
    if (!workspace) return apiError(404, 'Workspace not found.');
    if (!canManageWorkspace(workspace, auth.user.email)) {
      return apiError(403, 'Only workspace owners and admins can change member roles.');
    }
    if (target === workspace.ownerEmail.toLowerCase()) {
      return apiError(400, 'Cannot change the workspace owner role.');
    }
    const body = await request.json().catch(() => null);
    const role = ALLOWED_ROLES.has(body?.role) ? body.role : 'editor';
    await env.DB.prepare('UPDATE workspace_members SET role = ? WHERE workspace_id = ? AND lower(email) = ?')
      .bind(role, id, target)
      .run();
    await env.DB.prepare('UPDATE workspaces SET updated_at = ? WHERE id = ?').bind(nowIso(), id).run();
    return json({ workspace: await getWorkspace(env, id) });
  }

  if (wsMemberMatch && method === 'DELETE') {
    const id = decodeURIComponent(wsMemberMatch[1]);
    const target = decodeURIComponent(wsMemberMatch[2]).trim().toLowerCase();
    const auth = await requireUser(request, env);
    if (auth.error) return auth.error;
    const workspace = await getWorkspace(env, id);
    if (!workspace) return apiError(404, 'Workspace not found.');
    if (!canManageWorkspace(workspace, auth.user.email)) {
      return apiError(403, 'Only workspace owners and admins can remove members.');
    }
    await env.DB.prepare('DELETE FROM workspace_members WHERE workspace_id = ? AND lower(email) = ?')
      .bind(id, target)
      .run();
    await env.DB.prepare('UPDATE workspaces SET updated_at = ? WHERE id = ?').bind(nowIso(), id).run();
    return json({ workspace: await getWorkspace(env, id) });
  }

  return apiError(404, 'API route not found.');
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/api')) {
      try {
        return await handleApi(request, env, url);
      } catch (err) {
        return apiError(500, err?.message || 'Internal server error.');
      }
    }

    return env.ASSETS.fetch(request);
  },
};
