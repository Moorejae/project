import {
  CreateDocumentInput,
  CreateWorkspaceInput,
  Document,
  DocumentAttachment,
  DocumentShare,
  DocumentVersion,
  DocumentVisibility,
  PendingInvite,
  SharePermission,
  UpdateDocumentInput,
  UpdateWorkspaceInput,
  User,
  Workspace,
  WorkspaceRole,
} from '../types/document';

const ACTIVE_USER_KEY = 'ajaia_docs_active_user_v1';
const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? '';

export const SEEDED_USERS: User[] = [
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

let activeUserEmail: string | null = null;

function getActiveUserEmail(): string {
  if (activeUserEmail) return activeUserEmail;
  try {
    const saved = window.localStorage.getItem(ACTIVE_USER_KEY);
    if (saved && SEEDED_USERS.some((u) => u.email === saved)) {
      activeUserEmail = saved;
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  activeUserEmail = SEEDED_USERS[0].email;
  return activeUserEmail;
}

async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'X-User-Email': getActiveUserEmail(),
    ...(init.headers as Record<string, string> | undefined),
  };
  if (init.body && !(init.body instanceof Blob) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(`${API_BASE}${path}`, { ...init, headers });
  if (!response.ok) {
    let message = `Request failed with status ${response.status}.`;
    try {
      const body = (await response.json()) as { error?: string };
      if (body?.error) message = body.error;
    } catch {
      // keep default message
    }
    throw new Error(message);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export function getSeededUsers(): User[] {
  return SEEDED_USERS;
}

export function getUserByEmail(email: string): User | undefined {
  const normalized = email.toLowerCase();
  return SEEDED_USERS.find((user) => user.email.toLowerCase() === normalized);
}

export function getDisplayUser(email: string): User {
  const found = getUserByEmail(email);
  if (found) return found;

  const localPart = email.split('@')[0] || 'User';
  const parts = localPart.split(/[._-]+/).filter(Boolean);
  const name =
    parts.length > 0
      ? parts.map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(' ')
      : email;
  const initials =
    parts.length >= 2
      ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
      : name.slice(0, 2).toUpperCase();

  return {
    email,
    name,
    initials,
    color: 'slate',
  };
}

export function getPersistedActiveUserEmail(): string {
  return getActiveUserEmail();
}

export function setPersistedActiveUserEmail(email: string): void {
  activeUserEmail = email;
  try {
    window.localStorage.setItem(ACTIVE_USER_KEY, email);
  } catch {
    // ignore storage errors
  }
}

export async function getDocuments(userEmail?: string): Promise<Document[]> {
  if (userEmail) {
    activeUserEmail = userEmail.toLowerCase();
  }
  const { documents } = await api<{ documents: Document[] }>('/api/documents');
  return documents;
}

export async function getDocumentById(id: string): Promise<Document | null> {
  try {
    const { document } = await api<{ document: Document }>(`/api/documents/${encodeURIComponent(id)}`);
    return document;
  } catch {
    return null;
  }
}

export async function createDocument(input: CreateDocumentInput): Promise<Document> {
  if (input.ownerEmail) {
    activeUserEmail = input.ownerEmail.toLowerCase();
  }
  const { document } = await api<{ document: Document }>('/api/documents', {
    method: 'POST',
    body: JSON.stringify({
      title: input.title,
      contentHtml: input.contentHtml,
      fontFamily: input.fontFamily,
      visibility: input.visibility,
      workspaceId: input.workspaceId,
      attachments: input.attachments,
    }),
  });
  return document;
}

export async function updateDocument(
  id: string,
  updates: UpdateDocumentInput,
  requestingUserEmail?: string
): Promise<Document> {
  if (requestingUserEmail) {
    activeUserEmail = requestingUserEmail.toLowerCase();
  }
  const { document } = await api<{ document: Document }>(`/api/documents/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
  return document;
}

export async function saveDocumentVersion(
  docId: string,
  requestingUserEmail: string,
  note?: string
): Promise<Document> {
  activeUserEmail = requestingUserEmail.toLowerCase();
  const { document } = await api<{ document: Document }>(
    `/api/documents/${encodeURIComponent(docId)}/versions`,
    {
      method: 'POST',
      body: JSON.stringify({ note }),
    }
  );
  return document;
}

export async function restoreDocumentVersion(
  docId: string,
  versionId: string,
  requestingUserEmail: string
): Promise<Document> {
  activeUserEmail = requestingUserEmail.toLowerCase();
  const { document } = await api<{ document: Document }>(
    `/api/documents/${encodeURIComponent(docId)}/versions/${encodeURIComponent(versionId)}/restore`,
    { method: 'POST' }
  );
  return document;
}

export async function addDocumentAttachment(
  docId: string,
  attachment: Omit<DocumentAttachment, 'id' | 'uploadedAt' | 'uploadedBy'>,
  requestingUserEmail: string
): Promise<Document> {
  activeUserEmail = requestingUserEmail.toLowerCase();
  const { document } = await api<{ document: Document }>(
    `/api/documents/${encodeURIComponent(docId)}/attachments`,
    {
      method: 'POST',
      body: JSON.stringify({
        name: attachment.name,
        mimeType: attachment.mimeType,
        size: attachment.size,
        dataUrl: attachment.dataUrl,
      }),
    }
  );
  return document;
}

export async function removeDocumentAttachment(
  docId: string,
  attachmentId: string,
  requestingUserEmail: string
): Promise<Document> {
  activeUserEmail = requestingUserEmail.toLowerCase();
  const { document } = await api<{ document: Document }>(
    `/api/documents/${encodeURIComponent(docId)}/attachments/${encodeURIComponent(attachmentId)}`,
    { method: 'DELETE' }
  );
  return document;
}

export async function updateDocumentVisibility(
  id: string,
  visibility: DocumentVisibility,
  requestingUserEmail: string
): Promise<Document> {
  return updateDocument(id, { visibility }, requestingUserEmail);
}

export async function deleteDocument(id: string, requestingUserEmail: string): Promise<void> {
  activeUserEmail = requestingUserEmail.toLowerCase();
  await api<void>(`/api/documents/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function shareDocument(
  id: string,
  targetEmail: string,
  grantedByEmail: string,
  permission: SharePermission = 'edit'
): Promise<Document> {
  activeUserEmail = grantedByEmail.toLowerCase();
  const { document } = await api<{ document: Document }>(
    `/api/documents/${encodeURIComponent(id)}/shares`,
    {
      method: 'POST',
      body: JSON.stringify({ email: targetEmail, permission }),
    }
  );
  return document;
}

export async function respondToDocumentInvite(
  id: string,
  userEmail: string,
  action: 'accept' | 'decline'
): Promise<Document> {
  activeUserEmail = userEmail.toLowerCase();
  const { document } = await api<{ document: Document }>(
    `/api/documents/${encodeURIComponent(id)}/invite`,
    {
      method: 'POST',
      body: JSON.stringify({ action }),
    }
  );
  return document;
}

export async function updateSharePermission(
  id: string,
  targetEmail: string,
  requestingUserEmail: string,
  permission: SharePermission
): Promise<Document> {
  activeUserEmail = requestingUserEmail.toLowerCase();
  const { document } = await api<{ document: Document }>(
    `/api/documents/${encodeURIComponent(id)}/shares/${encodeURIComponent(targetEmail)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ permission }),
    }
  );
  return document;
}

export async function revokeShare(
  id: string,
  targetEmail: string,
  requestingUserEmail: string
): Promise<Document> {
  activeUserEmail = requestingUserEmail.toLowerCase();
  const { document } = await api<{ document: Document }>(
    `/api/documents/${encodeURIComponent(id)}/shares/${encodeURIComponent(targetEmail)}`,
    { method: 'DELETE' }
  );
  return document;
}

export function getUserWorkspaceRole(
  workspace: Workspace | undefined,
  userEmail: string
): 'owner' | WorkspaceRole | 'none' {
  if (!workspace) return 'none';
  const normalized = userEmail.toLowerCase();
  if (workspace.ownerEmail.toLowerCase() === normalized) return 'owner';
  if (!workspace.memberEmails.some((m) => m.toLowerCase() === normalized)) {
    return 'none';
  }
  const roleMap = workspace.memberRoles ?? {};
  const matchedKey = Object.keys(roleMap).find((k) => k.toLowerCase() === normalized);
  const role = matchedKey ? roleMap[matchedKey] : undefined;
  return role === 'admin' || role === 'viewer' ? role : 'editor';
}

export function isUserInWorkspace(workspace: Workspace | undefined, userEmail: string): boolean {
  return getUserWorkspaceRole(workspace, userEmail) !== 'none';
}

export function canManageWorkspace(workspace: Workspace | undefined, userEmail: string): boolean {
  const role = getUserWorkspaceRole(workspace, userEmail);
  return role === 'owner' || role === 'admin';
}

export function canContributeToWorkspace(
  workspace: Workspace | undefined,
  userEmail: string
): boolean {
  const role = getUserWorkspaceRole(workspace, userEmail);
  return role === 'owner' || role === 'admin' || role === 'editor';
}

export async function getWorkspaces(userEmail?: string): Promise<Workspace[]> {
  if (userEmail) {
    activeUserEmail = userEmail.toLowerCase();
  }
  const { workspaces } = await api<{ workspaces: Workspace[] }>('/api/workspaces');
  return workspaces;
}

export async function createWorkspace(input: CreateWorkspaceInput): Promise<Workspace> {
  if (input.ownerEmail) {
    activeUserEmail = input.ownerEmail.toLowerCase();
  }
  const { workspace } = await api<{ workspace: Workspace }>('/api/workspaces', {
    method: 'POST',
    body: JSON.stringify({
      name: input.name,
      description: input.description,
      memberEmails: input.memberEmails,
      memberRoles: input.memberRoles,
    }),
  });
  return workspace;
}

export async function updateWorkspace(
  id: string,
  updates: UpdateWorkspaceInput,
  requestingUserEmail: string
): Promise<Workspace> {
  activeUserEmail = requestingUserEmail.toLowerCase();
  const { workspace } = await api<{ workspace: Workspace }>(
    `/api/workspaces/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(updates),
    }
  );
  return workspace;
}

export async function addWorkspaceMember(
  id: string,
  targetEmail: string,
  requestingUserEmail: string,
  role: WorkspaceRole = 'editor'
): Promise<Workspace> {
  activeUserEmail = requestingUserEmail.toLowerCase();
  const { workspace } = await api<{ workspace: Workspace }>(
    `/api/workspaces/${encodeURIComponent(id)}/members`,
    {
      method: 'POST',
      body: JSON.stringify({ email: targetEmail, role }),
    }
  );
  return workspace;
}

export async function updateWorkspaceMemberRole(
  id: string,
  targetEmail: string,
  role: WorkspaceRole,
  requestingUserEmail: string
): Promise<Workspace> {
  activeUserEmail = requestingUserEmail.toLowerCase();
  const { workspace } = await api<{ workspace: Workspace }>(
    `/api/workspaces/${encodeURIComponent(id)}/members/${encodeURIComponent(targetEmail)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    }
  );
  return workspace;
}

export async function respondToWorkspaceInvite(
  id: string,
  userEmail: string,
  action: 'accept' | 'decline'
): Promise<Workspace> {
  activeUserEmail = userEmail.toLowerCase();
  const { workspace } = await api<{ workspace: Workspace }>(
    `/api/workspaces/${encodeURIComponent(id)}/invite`,
    {
      method: 'POST',
      body: JSON.stringify({ action }),
    }
  );
  return workspace;
}

export async function removeWorkspaceMember(
  id: string,
  targetEmail: string,
  requestingUserEmail: string
): Promise<Workspace> {
  activeUserEmail = requestingUserEmail.toLowerCase();
  const { workspace } = await api<{ workspace: Workspace }>(
    `/api/workspaces/${encodeURIComponent(id)}/members/${encodeURIComponent(targetEmail)}`,
    { method: 'DELETE' }
  );
  return workspace;
}

export async function getPendingInvites(userEmail: string): Promise<PendingInvite[]> {
  activeUserEmail = userEmail.toLowerCase();
  const { invites } = await api<{ invites: PendingInvite[] }>('/api/invites');
  return invites;
}

export async function deleteWorkspace(id: string, requestingUserEmail: string): Promise<void> {
  activeUserEmail = requestingUserEmail.toLowerCase();
  await api<void>(`/api/workspaces/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export function getUserDocumentPermission(
  doc: Document,
  userEmail: string,
  workspace?: Workspace
): 'owner' | SharePermission | 'none' {
  const normalized = userEmail.toLowerCase();
  if (doc.ownerEmail.toLowerCase() === normalized) return 'owner';

  const share = doc.shares.find((s) => s.email.toLowerCase() === normalized);
  if (share && (share.status ?? 'accepted') === 'accepted') {
    return share.permission === 'view' ? 'view' : 'edit';
  }

  if (
    doc.workspaceId &&
    workspace &&
    workspace.id === doc.workspaceId &&
    canContributeToWorkspace(workspace, normalized)
  ) {
    return 'edit';
  }

  if (doc.visibility === 'public') {
    return 'view';
  }

  return 'none';
}

export function canUserAccessDocument(
  doc: Document,
  userEmail: string,
  workspace?: Workspace
): boolean {
  return getUserDocumentPermission(doc, userEmail, workspace) !== 'none';
}

export function canUserEditDocument(
  doc: Document,
  userEmail: string,
  workspace?: Workspace
): boolean {
  const permission = getUserDocumentPermission(doc, userEmail, workspace);
  return permission === 'owner' || permission === 'edit';
}

export type { DocumentVersion };
