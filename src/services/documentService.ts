import {
  CreateDocumentInput,
  Document,
  DocumentShare,
  UpdateDocumentInput,
  User,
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
    activeUserEmail = userEmail;
  }
  const { documents } = await api<{ documents: Document[] }>('/api/documents');
  return documents;
}

export async function getDocumentById(id: string): Promise<Document | null> {
  try {
    const { document } = await api<{ document: Document }>(`/api/documents/${id}`);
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
    }),
  });
  return document;
}

export async function updateDocument(
  id: string,
  updates: UpdateDocumentInput
): Promise<Document> {
  const { document } = await api<{ document: Document }>(`/api/documents/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
  return document;
}

export async function deleteDocument(id: string, requestingUserEmail: string): Promise<void> {
  activeUserEmail = requestingUserEmail.toLowerCase();
  await api<void>(`/api/documents/${id}`, { method: 'DELETE' });
}

export async function shareDocument(
  id: string,
  targetEmail: string,
  grantedByEmail: string
): Promise<Document> {
  activeUserEmail = grantedByEmail.toLowerCase();
  const { document } = await api<{ document: Document }>(`/api/documents/${id}/shares`, {
    method: 'POST',
    body: JSON.stringify({ email: targetEmail }),
  });
  return document;
}

export async function revokeShare(
  id: string,
  targetEmail: string,
  requestingUserEmail: string
): Promise<Document> {
  activeUserEmail = requestingUserEmail.toLowerCase();
  const { document } = await api<{ document: Document }>(
    `/api/documents/${id}/shares/${encodeURIComponent(targetEmail)}`,
    { method: 'DELETE' }
  );
  return document;
}

export function canUserAccessDocument(doc: Document, userEmail: string): boolean {
  const normalized = userEmail.toLowerCase();
  return (
    doc.ownerEmail.toLowerCase() === normalized ||
    doc.shares.some((s: DocumentShare) => s.email.toLowerCase() === normalized)
  );
}
