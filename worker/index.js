const ALLOWED_FONTS = new Set(['sans', 'serif', 'mono']);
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

async function getShares(env, documentId) {
  const { results } = await env.DB.prepare(
    'SELECT email, granted_at, granted_by FROM shares WHERE document_id = ? ORDER BY granted_at ASC'
  )
    .bind(documentId)
    .all();
  return results.map((s) => ({ email: s.email, grantedAt: s.granted_at, grantedBy: s.granted_by }));
}

function rowToDocument(row, shares) {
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

async function getDocument(env, id) {
  const row = await env.DB.prepare('SELECT * FROM documents WHERE id = ?').bind(id).first();
  if (!row) return null;
  return rowToDocument(row, await getShares(env, id));
}

const canAccess = (doc, email) =>
  doc.ownerEmail.toLowerCase() === email || doc.shares.some((s) => s.email.toLowerCase() === email);
const isOwner = (doc, email) => doc.ownerEmail.toLowerCase() === email;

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

  if (pathname === '/api/documents' && method === 'GET') {
    const auth = await requireUser(request, env);
    if (auth.error) return auth.error;
    const email = auth.user.email.toLowerCase();
    const { results } = await env.DB.prepare(
      `SELECT DISTINCT d.* FROM documents d
       LEFT JOIN shares s ON s.document_id = d.id
       WHERE lower(d.owner_email) = ? OR lower(s.email) = ?
       ORDER BY d.updated_at DESC`
    )
      .bind(email, email)
      .all();
    const documents = [];
    for (const row of results) {
      documents.push(rowToDocument(row, await getShares(env, row.id)));
    }
    return json({ documents });
  }

  if (pathname === '/api/documents' && method === 'POST') {
    const auth = await requireUser(request, env);
    if (auth.error) return auth.error;
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') return apiError(400, 'Invalid JSON body.');
    const { title, contentHtml, fontFamily } = body;
    if (title !== undefined) {
      const err = validateTitle(title);
      if (err) return apiError(400, err);
    }
    if (fontFamily !== undefined && !ALLOWED_FONTS.has(fontFamily)) {
      return apiError(400, 'fontFamily must be one of: sans, serif, mono.');
    }
    if (contentHtml !== undefined && typeof contentHtml !== 'string') {
      return apiError(400, 'contentHtml must be a string.');
    }
    const id = `doc-${crypto.randomUUID()}`;
    const now = nowIso();
    await env.DB.prepare(
      `INSERT INTO documents (id, title, content_html, font_family, owner_email, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        id,
        (title ?? 'Untitled Document').trim() || 'Untitled Document',
        contentHtml ?? '<p><br></p>',
        fontFamily ?? 'sans',
        auth.user.email.toLowerCase(),
        now,
        now
      )
      .run();
    return json({ document: await getDocument(env, id) }, 201);
  }

  const docMatch = pathname.match(/^\/api\/documents\/([^/]+)$/);
  if (docMatch) {
    const id = decodeURIComponent(docMatch[1]);
    const auth = await requireUser(request, env);
    if (auth.error) return auth.error;
    const doc = await getDocument(env, id);
    if (!doc) return apiError(404, 'Document not found.');
    if (!canAccess(doc, auth.user.email.toLowerCase())) {
      return apiError(403, 'You do not have access to this document.');
    }

    if (method === 'GET') return json({ document: doc });

    if (method === 'PATCH') {
      const body = await request.json().catch(() => null);
      if (!body || typeof body !== 'object') return apiError(400, 'Invalid JSON body.');
      const { title, contentHtml, fontFamily } = body;
      if (title !== undefined) {
        const err = validateTitle(title);
        if (err) return apiError(400, err);
      }
      if (fontFamily !== undefined && !ALLOWED_FONTS.has(fontFamily)) {
        return apiError(400, 'fontFamily must be one of: sans, serif, mono.');
      }
      if (contentHtml !== undefined && typeof contentHtml !== 'string') {
        return apiError(400, 'contentHtml must be a string.');
      }
      await env.DB.prepare(
        'UPDATE documents SET title = ?, content_html = ?, font_family = ?, updated_at = ? WHERE id = ?'
      )
        .bind(
          title !== undefined ? title.trim() : doc.title,
          contentHtml !== undefined ? contentHtml : doc.contentHtml,
          fontFamily !== undefined ? fontFamily : doc.fontFamily,
          nowIso(),
          id
        )
        .run();
      return json({ document: await getDocument(env, id) });
    }

    if (method === 'DELETE') {
      if (!isOwner(doc, auth.user.email.toLowerCase())) {
        return apiError(403, 'Only the document owner can delete this document.');
      }
      await env.DB.prepare('DELETE FROM attachments WHERE document_id = ?').bind(id).run();
      await env.DB.prepare('DELETE FROM shares WHERE document_id = ?').bind(id).run();
      await env.DB.prepare('DELETE FROM documents WHERE id = ?').bind(id).run();
      return new Response(null, { status: 204 });
    }
  }

  const sharesMatch = pathname.match(/^\/api\/documents\/([^/]+)\/shares$/);
  if (sharesMatch && method === 'POST') {
    const id = decodeURIComponent(sharesMatch[1]);
    const auth = await requireUser(request, env);
    if (auth.error) return auth.error;
    const doc = await getDocument(env, id);
    if (!doc) return apiError(404, 'Document not found.');
    if (!isOwner(doc, auth.user.email.toLowerCase())) {
      return apiError(403, 'Only the document owner can manage sharing.');
    }
    const body = await request.json().catch(() => null);
    const target = String(body?.email || '').trim().toLowerCase();
    if (!EMAIL_RE.test(target)) return apiError(400, 'Please enter a valid email address.');
    if (target === doc.ownerEmail.toLowerCase()) {
      return apiError(400, 'This user already owns the document.');
    }
    const existing = await env.DB.prepare('SELECT 1 AS x FROM shares WHERE document_id = ? AND lower(email) = ?')
      .bind(id, target)
      .first();
    if (!existing) {
      await env.DB.prepare('INSERT INTO shares (document_id, email, granted_at, granted_by) VALUES (?, ?, ?, ?)')
        .bind(id, target, nowIso(), auth.user.email.toLowerCase())
        .run();
      await env.DB.prepare('UPDATE documents SET updated_at = ? WHERE id = ?').bind(nowIso(), id).run();
    }
    return json({ document: await getDocument(env, id) }, 201);
  }

  const revokeMatch = pathname.match(/^\/api\/documents\/([^/]+)\/shares\/(.+)$/);
  if (revokeMatch && method === 'DELETE') {
    const id = decodeURIComponent(revokeMatch[1]);
    const target = decodeURIComponent(revokeMatch[2]).trim().toLowerCase();
    const auth = await requireUser(request, env);
    if (auth.error) return auth.error;
    const doc = await getDocument(env, id);
    if (!doc) return apiError(404, 'Document not found.');
    if (!isOwner(doc, auth.user.email.toLowerCase())) {
      return apiError(403, 'Only the document owner can revoke access.');
    }
    await env.DB.prepare('DELETE FROM shares WHERE document_id = ? AND lower(email) = ?').bind(id, target).run();
    await env.DB.prepare('UPDATE documents SET updated_at = ? WHERE id = ?').bind(nowIso(), id).run();
    return json({ document: await getDocument(env, id) });
  }

  const attachMatch = pathname.match(/^\/api\/documents\/([^/]+)\/attachments$/);
  if (attachMatch) {
    const id = decodeURIComponent(attachMatch[1]);
    const auth = await requireUser(request, env);
    if (auth.error) return auth.error;
    const doc = await getDocument(env, id);
    if (!doc) return apiError(404, 'Document not found.');
    if (!canAccess(doc, auth.user.email.toLowerCase())) {
      return apiError(403, 'You do not have access to this document.');
    }

    if (method === 'GET') {
      const { results } = await env.DB.prepare(
        'SELECT id, document_id, file_name, mime_type, size, uploaded_by, uploaded_at FROM attachments WHERE document_id = ? ORDER BY uploaded_at DESC'
      )
        .bind(id)
        .all();
      return json({
        attachments: results.map((a) => ({
          id: a.id,
          documentId: a.document_id,
          fileName: a.file_name,
          mimeType: a.mime_type,
          size: a.size,
          uploadedBy: a.uploaded_by,
          uploadedAt: a.uploaded_at,
        })),
      });
    }

    if (method === 'POST') {
      const fileName = decodeURIComponent(request.headers.get('x-file-name') || '').trim();
      if (!fileName) return apiError(400, 'Missing X-File-Name header.');
      const buffer = await request.arrayBuffer();
      if (!buffer.byteLength) return apiError(400, 'Attachment body is empty.');
      const attachmentId = `att-${crypto.randomUUID()}`;
      const uploadedAt = nowIso();
      await env.DB.prepare(
        `INSERT INTO attachments (id, document_id, file_name, mime_type, size, content, uploaded_by, uploaded_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(
          attachmentId,
          id,
          fileName.slice(0, 200),
          request.headers.get('content-type') || 'application/octet-stream',
          buffer.byteLength,
          buffer,
          auth.user.email.toLowerCase(),
          uploadedAt
        )
        .run();
      return json(
        {
          attachment: {
            id: attachmentId,
            documentId: id,
            fileName: fileName.slice(0, 200),
            mimeType: request.headers.get('content-type') || 'application/octet-stream',
            size: buffer.byteLength,
            uploadedBy: auth.user.email.toLowerCase(),
            uploadedAt,
          },
        },
        201
      );
    }
  }

  const attGetMatch = pathname.match(/^\/api\/attachments\/([^/]+)$/);
  if (attGetMatch && method === 'GET') {
    const auth = await requireUser(request, env);
    if (auth.error) return auth.error;
    const attachment = await env.DB.prepare('SELECT * FROM attachments WHERE id = ?').bind(attGetMatch[1]).first();
    if (!attachment) return apiError(404, 'Attachment not found.');
    const doc = await getDocument(env, attachment.document_id);
    if (!doc || !canAccess(doc, auth.user.email.toLowerCase())) {
      return apiError(403, 'You do not have access to this attachment.');
    }
    let bytes;
    if (attachment.content instanceof ArrayBuffer) {
      bytes = new Uint8Array(attachment.content);
    } else if (ArrayBuffer.isView(attachment.content)) {
      bytes = new Uint8Array(attachment.content.buffer, attachment.content.byteOffset, attachment.content.byteLength);
    } else if (Array.isArray(attachment.content)) {
      bytes = new Uint8Array(attachment.content);
    } else {
      bytes = new TextEncoder().encode(String(attachment.content ?? ''));
    }
    return new Response(bytes, {
      headers: {
        'content-type': attachment.mime_type,
        'content-length': String(bytes.byteLength),
        'content-disposition': `inline; filename="${String(attachment.file_name).replace(/"/g, '')}"`,
      },
    });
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
