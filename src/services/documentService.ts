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

const STORAGE_KEY = 'ajaia_docs_records_v1';
const WORKSPACES_KEY = 'ajaia_docs_workspaces_v1';
const ACTIVE_USER_KEY = 'ajaia_docs_active_user_v1';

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

function createSeedWorkspaces(): Workspace[] {
  const now = Date.now();
  const fourDaysAgo = new Date(now - 96 * 60 * 60 * 1000).toISOString();
  const sixHoursAgo = new Date(now - 6 * 60 * 60 * 1000).toISOString();
  return [
    {
      id: 'ws-product-engineering',
      name: 'Product & Engineering',
      description: 'Shared specs, architecture notes, and release plans visible to the whole team.',
      ownerEmail: 'alice@ajaia.test',
      memberEmails: ['bob@ajaia.test'],
      memberRoles: { 'bob@ajaia.test': 'editor' },
      pendingMemberEmails: [],
      pendingMemberRoles: {},
      createdAt: fourDaysAgo,
      updatedAt: sixHoursAgo,
    },
  ];
}

function createSeedDocuments(): Document[] {
  const now = Date.now();
  const twoHoursAgo = new Date(now - 2 * 60 * 60 * 1000).toISOString();
  const sixHoursAgo = new Date(now - 6 * 60 * 60 * 1000).toISOString();
  const oneDayAgo = new Date(now - 26 * 60 * 60 * 1000).toISOString();
  const threeDaysAgo = new Date(now - 72 * 60 * 60 * 1000).toISOString();
  const fiveDaysAgo = new Date(now - 120 * 60 * 60 * 1000).toISOString();

  return [
    {
      id: 'doc-q1-product-brief',
      title: 'Q1 Collaborative Workspace Roadmap',
      visibility: 'private',
      ownerEmail: 'alice@ajaia.test',
      shares: [
        {
          email: 'bob@ajaia.test',
          permission: 'edit',
          status: 'accepted',
          grantedAt: oneDayAgo,
          grantedBy: 'alice@ajaia.test',
        },
      ],
      createdAt: fiveDaysAgo,
      updatedAt: twoHoursAgo,
      contentHtml: [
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
    },
    {
      id: 'doc-launch-checklist',
      title: 'Editorial Style Guide & Launch Notes',
      visibility: 'private',
      ownerEmail: 'alice@ajaia.test',
      shares: [],
      createdAt: threeDaysAgo,
      updatedAt: oneDayAgo,
      contentHtml: [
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
    },
    {
      id: 'doc-ws-architecture-notes',
      title: 'Shared Team Onboarding Checklist',
      visibility: 'private',
      workspaceId: 'ws-product-engineering',
      ownerEmail: 'alice@ajaia.test',
      shares: [],
      createdAt: threeDaysAgo,
      updatedAt: sixHoursAgo,
      contentHtml: [
        '<h1>Shared Team Onboarding Checklist</h1>',
        '<p>Every member of the <strong>Product &amp; Engineering</strong> workspace can view, edit, and import documents directly into this directory.</p>',
        '<h2>First Week Goals</h2>',
        '<ul>',
        '<li>Review the latest product specs and quarterly roadmap notes.</li>',
        '<li>Add your technical design drafts directly into this workspace.</li>',
        '<li>Invite additional teammates when kicking off a new initiative.</li>',
        '</ul>',
      ].join(''),
    },
  ];
}

function isStorageAvailable(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
  } catch {
    return false;
  }
}

function readDocumentsFromStorage(): Document[] {
  if (!isStorageAvailable()) {
    return createSeedDocuments();
  }

  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    const seeded = createSeedDocuments();
    writeDocumentsToStorage(seeded);
    return seeded;
  }

  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      const seeded = createSeedDocuments();
      writeDocumentsToStorage(seeded);
      return seeded;
    }
    return parsed as Document[];
  } catch {
    const seeded = createSeedDocuments();
    writeDocumentsToStorage(seeded);
    return seeded;
  }
}

function writeDocumentsToStorage(docs: Document[]): void {
  if (!isStorageAvailable()) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(docs));
  } catch (err) {
    if (
      err instanceof DOMException &&
      (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED')
    ) {
      throw new Error(
        'Browser storage is full. Try removing an existing attachment before adding a new one.'
      );
    }
    throw err;
  }
}

function readWorkspacesFromStorage(): Workspace[] {
  if (!isStorageAvailable()) {
    return createSeedWorkspaces();
  }

  const raw = window.localStorage.getItem(WORKSPACES_KEY);
  if (!raw) {
    const seeded = createSeedWorkspaces();
    writeWorkspacesToStorage(seeded);
    return seeded;
  }

  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      const seeded = createSeedWorkspaces();
      writeWorkspacesToStorage(seeded);
      return seeded;
    }
    return parsed as Workspace[];
  } catch {
    const seeded = createSeedWorkspaces();
    writeWorkspacesToStorage(seeded);
    return seeded;
  }
}

function writeWorkspacesToStorage(workspaces: Workspace[]): void {
  if (!isStorageAvailable()) return;
  window.localStorage.setItem(WORKSPACES_KEY, JSON.stringify(workspaces));
}

function generateId(prefix = 'doc'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

// Simulate minimal async latency so saving states feel natural and match REST API behavior
function delay(ms = 80): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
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
  if (!isStorageAvailable()) return SEEDED_USERS[0].email;
  const saved = window.localStorage.getItem(ACTIVE_USER_KEY);
  if (saved && SEEDED_USERS.some((u) => u.email === saved)) {
    return saved;
  }
  return SEEDED_USERS[0].email;
}

export function setPersistedActiveUserEmail(email: string): void {
  if (!isStorageAvailable()) return;
  window.localStorage.setItem(ACTIVE_USER_KEY, email);
}

/**
 * Retrieves all documents accessible to the given user (owned, shared with them,
 * public documents, or documents inside workspaces they belong to), sorted by most recently updated first.
 */
export async function getDocuments(userEmail?: string): Promise<Document[]> {
  await delay(40);
  const docs = readDocumentsFromStorage();
  const workspaces = readWorkspacesFromStorage();
  const sorted = [...docs].sort(
    (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)
  );
  if (!userEmail) return sorted;

  return sorted.filter((doc) => {
    const ws = doc.workspaceId ? workspaces.find((w) => w.id === doc.workspaceId) : undefined;
    return canUserAccessDocument(doc, userEmail, ws);
  });
}

/**
 * Retrieves a single document by ID.
 */
export async function getDocumentById(id: string): Promise<Document | null> {
  await delay(30);
  const docs = readDocumentsFromStorage();
  return docs.find((doc) => doc.id === id) ?? null;
}

/**
 * Creates a new document owned by the specified user.
 */
export async function createDocument(input: CreateDocumentInput): Promise<Document> {
  await delay(80);
  const now = new Date().toISOString();
  const newDoc: Document = {
    id: generateId('doc'),
    title: input.title.trim() || 'Untitled Document',
    contentHtml: input.contentHtml ?? '<p><br></p>',
    fontFamily: input.fontFamily ?? 'sans',
    visibility: input.visibility ?? 'private',
    workspaceId: input.workspaceId ?? null,
    attachments: input.attachments ?? [],
    ownerEmail: input.ownerEmail.toLowerCase(),
    shares: input.shares ?? [],
    createdAt: now,
    updatedAt: now,
  };

  const docs = readDocumentsFromStorage();
  docs.unshift(newDoc);
  writeDocumentsToStorage(docs);
  return newDoc;
}

/**
 * Updates an existing document's title, contentHtml, fontFamily, visibility, and/or workspaceId.
 */
export async function updateDocument(
  id: string,
  updates: UpdateDocumentInput,
  requestingUserEmail?: string
): Promise<Document> {
  await delay(100);
  const docs = readDocumentsFromStorage();
  const index = docs.findIndex((doc) => doc.id === id);
  if (index === -1) {
    throw new Error('Document not found.');
  }

  const current = docs[index];
  const workspaces = readWorkspacesFromStorage();
  const ws = current.workspaceId
    ? workspaces.find((w) => w.id === current.workspaceId)
    : undefined;

  if (requestingUserEmail && !canUserEditDocument(current, requestingUserEmail, ws)) {
    throw new Error('You have view-only access to this document.');
  }

  if (
    updates.visibility !== undefined &&
    requestingUserEmail &&
    current.ownerEmail.toLowerCase() !== requestingUserEmail.toLowerCase()
  ) {
    throw new Error('Only the document owner can change visibility.');
  }

  const contentChanged =
    (updates.title !== undefined && updates.title.trim() !== current.title) ||
    (updates.contentHtml !== undefined && updates.contentHtml !== current.contentHtml);

  let nextVersions = current.versions ?? [];
  if (contentChanged) {
    const lastVersion = nextVersions[0];
    const nowMs = Date.now();
    const shouldCoalesce =
      lastVersion &&
      !lastVersion.note &&
      lastVersion.savedBy.toLowerCase() === (requestingUserEmail ?? current.ownerEmail).toLowerCase() &&
      nowMs - Date.parse(lastVersion.savedAt) < 30_000;

    if (!shouldCoalesce) {
      const snapshot: DocumentVersion = {
        id: generateId('ver'),
        title: current.title,
        contentHtml: current.contentHtml,
        fontFamily: current.fontFamily ?? 'sans',
        savedAt: current.updatedAt,
        savedBy: requestingUserEmail?.toLowerCase() ?? current.ownerEmail.toLowerCase(),
      };
      nextVersions = [snapshot, ...nextVersions].slice(0, 25);
    }
  }

  const updated: Document = {
    ...current,
    ...(updates.title !== undefined ? { title: updates.title.trim() } : {}),
    ...(updates.contentHtml !== undefined ? { contentHtml: updates.contentHtml } : {}),
    ...(updates.fontFamily !== undefined ? { fontFamily: updates.fontFamily } : {}),
    ...(updates.visibility !== undefined ? { visibility: updates.visibility } : {}),
    ...(updates.workspaceId !== undefined ? { workspaceId: updates.workspaceId } : {}),
    ...(updates.attachments !== undefined ? { attachments: updates.attachments } : {}),
    versions: nextVersions,
    updatedAt: new Date().toISOString(),
  };

  docs[index] = updated;
  writeDocumentsToStorage(docs);
  return updated;
}

/**
 * Saves an explicit named version snapshot of the current document. Requires edit permission.
 */
export async function saveDocumentVersion(
  docId: string,
  requestingUserEmail: string,
  note?: string
): Promise<Document> {
  await delay(60);
  const docs = readDocumentsFromStorage();
  const index = docs.findIndex((doc) => doc.id === docId);
  if (index === -1) {
    throw new Error('Document not found.');
  }

  const current = docs[index];
  const workspaces = readWorkspacesFromStorage();
  const ws = current.workspaceId
    ? workspaces.find((w) => w.id === current.workspaceId)
    : undefined;
  if (!canUserEditDocument(current, requestingUserEmail, ws)) {
    throw new Error('You have view-only access to this document.');
  }

  const snapshot: DocumentVersion = {
    id: generateId('ver'),
    title: current.title,
    contentHtml: current.contentHtml,
    fontFamily: current.fontFamily ?? 'sans',
    savedAt: new Date().toISOString(),
    savedBy: requestingUserEmail.toLowerCase(),
    note: note?.trim() || 'Saved checkpoint',
  };

  const updated: Document = {
    ...current,
    versions: [snapshot, ...(current.versions ?? [])].slice(0, 25),
    updatedAt: new Date().toISOString(),
  };

  docs[index] = updated;
  writeDocumentsToStorage(docs);
  return updated;
}

/**
 * Restores a previous version snapshot. Saves the current state as a safety checkpoint first.
 */
export async function restoreDocumentVersion(
  docId: string,
  versionId: string,
  requestingUserEmail: string
): Promise<Document> {
  await delay(80);
  const docs = readDocumentsFromStorage();
  const index = docs.findIndex((doc) => doc.id === docId);
  if (index === -1) {
    throw new Error('Document not found.');
  }

  const current = docs[index];
  const workspaces = readWorkspacesFromStorage();
  const ws = current.workspaceId
    ? workspaces.find((w) => w.id === current.workspaceId)
    : undefined;
  if (!canUserEditDocument(current, requestingUserEmail, ws)) {
    throw new Error('You have view-only access to this document.');
  }

  const target = (current.versions ?? []).find((v) => v.id === versionId);
  if (!target) {
    throw new Error('Version snapshot not found.');
  }

  const safetySnapshot: DocumentVersion = {
    id: generateId('ver'),
    title: current.title,
    contentHtml: current.contentHtml,
    fontFamily: current.fontFamily ?? 'sans',
    savedAt: new Date().toISOString(),
    savedBy: requestingUserEmail.toLowerCase(),
    note: 'Before restore',
  };

  const updated: Document = {
    ...current,
    title: target.title,
    contentHtml: target.contentHtml,
    fontFamily: target.fontFamily ?? current.fontFamily ?? 'sans',
    versions: [safetySnapshot, ...(current.versions ?? [])].slice(0, 25),
    updatedAt: new Date().toISOString(),
  };

  docs[index] = updated;
  writeDocumentsToStorage(docs);
  return updated;
}

/**
 * Adds a file attachment associated with a document. Requires edit permission.
 */
export async function addDocumentAttachment(
  docId: string,
  attachment: Omit<DocumentAttachment, 'id' | 'uploadedAt' | 'uploadedBy'>,
  requestingUserEmail: string
): Promise<Document> {
  await delay(80);
  const docs = readDocumentsFromStorage();
  const index = docs.findIndex((doc) => doc.id === docId);
  if (index === -1) {
    throw new Error('Document not found.');
  }

  const current = docs[index];
  const workspaces = readWorkspacesFromStorage();
  const ws = current.workspaceId
    ? workspaces.find((w) => w.id === current.workspaceId)
    : undefined;
  if (!canUserEditDocument(current, requestingUserEmail, ws)) {
    throw new Error('You have view-only access to this document.');
  }

  const record: DocumentAttachment = {
    ...attachment,
    id: generateId('att'),
    uploadedAt: new Date().toISOString(),
    uploadedBy: requestingUserEmail.toLowerCase(),
  };

  const updated: Document = {
    ...current,
    attachments: [...(current.attachments ?? []), record],
    updatedAt: new Date().toISOString(),
  };

  docs[index] = updated;
  writeDocumentsToStorage(docs);
  return updated;
}

/**
 * Removes an attachment from a document. Requires edit permission.
 */
export async function removeDocumentAttachment(
  docId: string,
  attachmentId: string,
  requestingUserEmail: string
): Promise<Document> {
  await delay(60);
  const docs = readDocumentsFromStorage();
  const index = docs.findIndex((doc) => doc.id === docId);
  if (index === -1) {
    throw new Error('Document not found.');
  }

  const current = docs[index];
  const workspaces = readWorkspacesFromStorage();
  const ws = current.workspaceId
    ? workspaces.find((w) => w.id === current.workspaceId)
    : undefined;
  if (!canUserEditDocument(current, requestingUserEmail, ws)) {
    throw new Error('You have view-only access to this document.');
  }

  const updated: Document = {
    ...current,
    attachments: (current.attachments ?? []).filter((a) => a.id !== attachmentId),
    updatedAt: new Date().toISOString(),
  };

  docs[index] = updated;
  writeDocumentsToStorage(docs);
  return updated;
}

/**
 * Updates a document's visibility ('private' | 'public'). Owner only.
 */
export async function updateDocumentVisibility(
  id: string,
  visibility: DocumentVisibility,
  requestingUserEmail: string
): Promise<Document> {
  return updateDocument(id, { visibility }, requestingUserEmail);
}

/**
 * Deletes a document permanently. Only the owner is allowed to delete.
 */
export async function deleteDocument(id: string, requestingUserEmail: string): Promise<void> {
  await delay(80);
  const docs = readDocumentsFromStorage();
  const doc = docs.find((d) => d.id === id);
  if (!doc) {
    throw new Error('Document not found.');
  }
  if (doc.ownerEmail.toLowerCase() !== requestingUserEmail.toLowerCase()) {
    throw new Error('Only the document owner can delete this document.');
  }
  const filtered = docs.filter((d) => d.id !== id);
  writeDocumentsToStorage(filtered);
}

/**
 * Grants access to a document for a collaborator email with edit or view-only permission.
 */
export async function shareDocument(
  id: string,
  targetEmail: string,
  grantedByEmail: string,
  permission: SharePermission = 'edit'
): Promise<Document> {
  await delay(80);
  const docs = readDocumentsFromStorage();
  const index = docs.findIndex((d) => d.id === id);
  if (index === -1) {
    throw new Error('Document not found.');
  }

  const doc = docs[index];
  if (doc.ownerEmail.toLowerCase() !== grantedByEmail.toLowerCase()) {
    throw new Error('Only the document owner can manage sharing.');
  }

  const normalizedTarget = targetEmail.trim().toLowerCase();
  if (normalizedTarget === doc.ownerEmail.toLowerCase()) {
    throw new Error('This user already owns the document.');
  }

  const existingIndex = doc.shares.findIndex(
    (s) => s.email.toLowerCase() === normalizedTarget
  );
  if (existingIndex !== -1) {
    const existing = doc.shares[existingIndex];
    const updatedShares = [...doc.shares];
    // Re-inviting a declined collaborator sets status back to pending
    updatedShares[existingIndex] = {
      ...existing,
      permission,
      status: existing.status === 'declined' ? 'pending' : (existing.status ?? 'accepted'),
      grantedAt:
        existing.status === 'declined' ? new Date().toISOString() : existing.grantedAt,
      grantedBy: grantedByEmail.toLowerCase(),
    };
    const updated: Document = {
      ...doc,
      shares: updatedShares,
      updatedAt: new Date().toISOString(),
    };
    docs[index] = updated;
    writeDocumentsToStorage(docs);
    return updated;
  }

  const newShare: DocumentShare = {
    email: normalizedTarget,
    permission,
    status: 'pending',
    grantedAt: new Date().toISOString(),
    grantedBy: grantedByEmail.toLowerCase(),
  };

  const updated: Document = {
    ...doc,
    shares: [...doc.shares, newShare],
    updatedAt: new Date().toISOString(),
  };

  docs[index] = updated;
  writeDocumentsToStorage(docs);
  return updated;
}

/**
 * Allows an invited collaborator to accept or decline a pending document share invite.
 */
export async function respondToDocumentInvite(
  id: string,
  userEmail: string,
  action: 'accept' | 'decline'
): Promise<Document> {
  await delay(60);
  const docs = readDocumentsFromStorage();
  const index = docs.findIndex((d) => d.id === id);
  if (index === -1) {
    throw new Error('Document not found.');
  }

  const doc = docs[index];
  const normalized = userEmail.trim().toLowerCase();
  const shareIndex = doc.shares.findIndex((s) => s.email.toLowerCase() === normalized);
  if (shareIndex === -1) {
    throw new Error('Invitation not found.');
  }

  const updatedShares = [...doc.shares];
  updatedShares[shareIndex] = {
    ...updatedShares[shareIndex],
    status: action === 'accept' ? 'accepted' : 'declined',
  };

  const updated: Document = {
    ...doc,
    shares: updatedShares,
    updatedAt: new Date().toISOString(),
  };

  docs[index] = updated;
  writeDocumentsToStorage(docs);
  return updated;
}

/**
 * Updates an existing collaborator's permission ('edit' or 'view').
 */
export async function updateSharePermission(
  id: string,
  targetEmail: string,
  requestingUserEmail: string,
  permission: SharePermission
): Promise<Document> {
  await delay(60);
  const docs = readDocumentsFromStorage();
  const index = docs.findIndex((d) => d.id === id);
  if (index === -1) {
    throw new Error('Document not found.');
  }

  const doc = docs[index];
  if (doc.ownerEmail.toLowerCase() !== requestingUserEmail.toLowerCase()) {
    throw new Error('Only the document owner can change permissions.');
  }

  const normalizedTarget = targetEmail.trim().toLowerCase();
  const updated: Document = {
    ...doc,
    shares: doc.shares.map((s) =>
      s.email.toLowerCase() === normalizedTarget ? { ...s, permission } : s
    ),
    updatedAt: new Date().toISOString(),
  };

  docs[index] = updated;
  writeDocumentsToStorage(docs);
  return updated;
}

/**
 * Revokes a collaborator's access to a document.
 */
export async function revokeShare(
  id: string,
  targetEmail: string,
  requestingUserEmail: string
): Promise<Document> {
  await delay(80);
  const docs = readDocumentsFromStorage();
  const index = docs.findIndex((d) => d.id === id);
  if (index === -1) {
    throw new Error('Document not found.');
  }

  const doc = docs[index];
  if (doc.ownerEmail.toLowerCase() !== requestingUserEmail.toLowerCase()) {
    throw new Error('Only the document owner can revoke access.');
  }

  const normalizedTarget = targetEmail.trim().toLowerCase();
  const updated: Document = {
    ...doc,
    shares: doc.shares.filter((s) => s.email.toLowerCase() !== normalizedTarget),
    updatedAt: new Date().toISOString(),
  };

  docs[index] = updated;
  writeDocumentsToStorage(docs);
  return updated;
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

/**
 * Returns workspaces visible to the user (owner or accepted member).
 */
export async function getWorkspaces(userEmail?: string): Promise<Workspace[]> {
  await delay(30);
  const workspaces = readWorkspacesFromStorage();
  const sorted = [...workspaces].sort(
    (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)
  );
  if (!userEmail) return sorted;
  return sorted.filter((ws) => isUserInWorkspace(ws, userEmail));
}

export async function createWorkspace(input: CreateWorkspaceInput): Promise<Workspace> {
  await delay(60);
  const now = new Date().toISOString();
  const ownerEmail = input.ownerEmail.toLowerCase();
  const pendingMemberEmails = Array.from(
    new Set(
      (input.memberEmails ?? [])
        .map((e) => e.trim().toLowerCase())
        .filter((e) => e && e !== ownerEmail)
    )
  );
  const pendingMemberRoles: Record<string, WorkspaceRole> = {};
  for (const email of pendingMemberEmails) {
    pendingMemberRoles[email] = input.memberRoles?.[email] ?? 'editor';
  }

  const newWorkspace: Workspace = {
    id: generateId('ws'),
    name: input.name.trim() || 'Untitled Workspace',
    description: input.description?.trim() || '',
    ownerEmail,
    memberEmails: [],
    memberRoles: {},
    pendingMemberEmails,
    pendingMemberRoles,
    createdAt: now,
    updatedAt: now,
  };

  const workspaces = readWorkspacesFromStorage();
  workspaces.unshift(newWorkspace);
  writeWorkspacesToStorage(workspaces);
  return newWorkspace;
}

export async function updateWorkspace(
  id: string,
  updates: UpdateWorkspaceInput,
  requestingUserEmail: string
): Promise<Workspace> {
  await delay(60);
  const workspaces = readWorkspacesFromStorage();
  const index = workspaces.findIndex((w) => w.id === id);
  if (index === -1) {
    throw new Error('Workspace not found.');
  }
  const current = workspaces[index];
  if (!canManageWorkspace(current, requestingUserEmail)) {
    throw new Error('Only workspace owners and admins can rename this workspace.');
  }

  const updated: Workspace = {
    ...current,
    ...(updates.name !== undefined ? { name: updates.name.trim() } : {}),
    ...(updates.description !== undefined ? { description: updates.description.trim() } : {}),
    updatedAt: new Date().toISOString(),
  };
  workspaces[index] = updated;
  writeWorkspacesToStorage(workspaces);
  return updated;
}

export async function addWorkspaceMember(
  id: string,
  targetEmail: string,
  requestingUserEmail: string,
  role: WorkspaceRole = 'editor'
): Promise<Workspace> {
  await delay(60);
  const workspaces = readWorkspacesFromStorage();
  const index = workspaces.findIndex((w) => w.id === id);
  if (index === -1) {
    throw new Error('Workspace not found.');
  }
  const current = workspaces[index];
  if (!canManageWorkspace(current, requestingUserEmail)) {
    throw new Error('Only workspace owners and admins can invite teammates.');
  }

  const normalized = targetEmail.trim().toLowerCase();
  if (normalized === current.ownerEmail.toLowerCase()) {
    throw new Error('This user already owns the workspace.');
  }
  if (current.memberEmails.some((m) => m.toLowerCase() === normalized)) {
    return current;
  }
  const existingPending = current.pendingMemberEmails ?? [];
  if (existingPending.some((m) => m.toLowerCase() === normalized)) {
    return current;
  }

  const updated: Workspace = {
    ...current,
    pendingMemberEmails: [...existingPending, normalized],
    pendingMemberRoles: {
      ...(current.pendingMemberRoles ?? {}),
      [normalized]: role,
    },
    updatedAt: new Date().toISOString(),
  };
  workspaces[index] = updated;
  writeWorkspacesToStorage(workspaces);
  return updated;
}

export async function updateWorkspaceMemberRole(
  id: string,
  targetEmail: string,
  role: WorkspaceRole,
  requestingUserEmail: string
): Promise<Workspace> {
  await delay(60);
  const workspaces = readWorkspacesFromStorage();
  const index = workspaces.findIndex((w) => w.id === id);
  if (index === -1) {
    throw new Error('Workspace not found.');
  }
  const current = workspaces[index];
  const actorRole = getUserWorkspaceRole(current, requestingUserEmail);
  if (actorRole !== 'owner' && actorRole !== 'admin') {
    throw new Error('Only workspace owners and admins can change member roles.');
  }

  const normalized = targetEmail.trim().toLowerCase();
  if (normalized === current.ownerEmail.toLowerCase()) {
    throw new Error('Cannot change the workspace owner role.');
  }
  const currentTargetRole = getUserWorkspaceRole(current, normalized);
  if (actorRole === 'admin' && (role === 'admin' || currentTargetRole === 'admin')) {
    throw new Error('Only the workspace owner can manage Admin roles.');
  }

  const updated: Workspace = {
    ...current,
    memberRoles: {
      ...(current.memberRoles ?? {}),
      [normalized]: role,
    },
    updatedAt: new Date().toISOString(),
  };
  workspaces[index] = updated;
  writeWorkspacesToStorage(workspaces);
  return updated;
}

export async function respondToWorkspaceInvite(
  id: string,
  userEmail: string,
  action: 'accept' | 'decline'
): Promise<Workspace> {
  await delay(60);
  const workspaces = readWorkspacesFromStorage();
  const index = workspaces.findIndex((w) => w.id === id);
  if (index === -1) {
    throw new Error('Workspace not found.');
  }
  const current = workspaces[index];
  const normalized = userEmail.trim().toLowerCase();
  const pending = current.pendingMemberEmails ?? [];
  if (!pending.some((m) => m.toLowerCase() === normalized)) {
    throw new Error('Workspace invitation not found.');
  }

  const nextPending = pending.filter((m) => m.toLowerCase() !== normalized);
  const nextPendingRoles = { ...(current.pendingMemberRoles ?? {}) };
  const assignedRole: WorkspaceRole = nextPendingRoles[normalized] ?? 'editor';
  delete nextPendingRoles[normalized];

  const nextMembers =
    action === 'accept' && !current.memberEmails.some((m) => m.toLowerCase() === normalized)
      ? [...current.memberEmails, normalized]
      : current.memberEmails;

  const nextMemberRoles = { ...(current.memberRoles ?? {}) };
  if (action === 'accept') {
    nextMemberRoles[normalized] = assignedRole;
  }

  const updated: Workspace = {
    ...current,
    memberEmails: nextMembers,
    memberRoles: nextMemberRoles,
    pendingMemberEmails: nextPending,
    pendingMemberRoles: nextPendingRoles,
    updatedAt: new Date().toISOString(),
  };
  workspaces[index] = updated;
  writeWorkspacesToStorage(workspaces);
  return updated;
}

export async function removeWorkspaceMember(
  id: string,
  targetEmail: string,
  requestingUserEmail: string
): Promise<Workspace> {
  await delay(60);
  const workspaces = readWorkspacesFromStorage();
  const index = workspaces.findIndex((w) => w.id === id);
  if (index === -1) {
    throw new Error('Workspace not found.');
  }
  const current = workspaces[index];
  const actorRole = getUserWorkspaceRole(current, requestingUserEmail);
  if (actorRole !== 'owner' && actorRole !== 'admin') {
    throw new Error('Only workspace owners and admins can remove members.');
  }

  const normalized = targetEmail.trim().toLowerCase();
  const targetRole = getUserWorkspaceRole(current, normalized);
  if (actorRole === 'admin' && targetRole === 'admin') {
    throw new Error('Only the workspace owner can remove another admin.');
  }

  const nextMemberRoles = { ...(current.memberRoles ?? {}) };
  delete nextMemberRoles[normalized];
  const nextPendingRoles = { ...(current.pendingMemberRoles ?? {}) };
  delete nextPendingRoles[normalized];

  const updated: Workspace = {
    ...current,
    memberEmails: current.memberEmails.filter((m) => m.toLowerCase() !== normalized),
    memberRoles: nextMemberRoles,
    pendingMemberEmails: (current.pendingMemberEmails ?? []).filter(
      (m) => m.toLowerCase() !== normalized
    ),
    pendingMemberRoles: nextPendingRoles,
    updatedAt: new Date().toISOString(),
  };
  workspaces[index] = updated;
  writeWorkspacesToStorage(workspaces);
  return updated;
}

/**
 * Returns all pending document share invites and workspace invites for the specified user.
 */
export async function getPendingInvites(userEmail: string): Promise<PendingInvite[]> {
  await delay(30);
  const normalized = userEmail.trim().toLowerCase();
  const docs = readDocumentsFromStorage();
  const workspaces = readWorkspacesFromStorage();
  const invites: PendingInvite[] = [];

  for (const doc of docs) {
    const share = doc.shares.find(
      (s) => s.email.toLowerCase() === normalized && s.status === 'pending'
    );
    if (share) {
      invites.push({
        kind: 'document',
        id: `doc-invite-${doc.id}`,
        docId: doc.id,
        title: doc.title,
        invitedBy: share.grantedBy || doc.ownerEmail,
        invitedAt: share.grantedAt,
        permission: share.permission === 'view' ? 'view' : 'edit',
      });
    }
  }

  for (const ws of workspaces) {
    const isPending = (ws.pendingMemberEmails ?? []).some(
      (email) => email.toLowerCase() === normalized
    );
    if (isPending) {
      const roleMap = ws.pendingMemberRoles ?? {};
      const matchedKey = Object.keys(roleMap).find((k) => k.toLowerCase() === normalized);
      const role: WorkspaceRole = (matchedKey ? roleMap[matchedKey] : undefined) ?? 'editor';
      invites.push({
        kind: 'workspace',
        id: `ws-invite-${ws.id}`,
        workspaceId: ws.id,
        name: ws.name,
        description: ws.description,
        invitedBy: ws.ownerEmail,
        invitedAt: ws.updatedAt,
        role,
      });
    }
  }

  return invites.sort((a, b) => Date.parse(b.invitedAt) - Date.parse(a.invitedAt));
}

export async function deleteWorkspace(id: string, requestingUserEmail: string): Promise<void> {
  await delay(60);
  const workspaces = readWorkspacesFromStorage();
  const ws = workspaces.find((w) => w.id === id);
  if (!ws) {
    throw new Error('Workspace not found.');
  }
  if (ws.ownerEmail.toLowerCase() !== requestingUserEmail.toLowerCase()) {
    throw new Error('Only the workspace owner can delete this workspace.');
  }

  // Detach documents instead of deleting users' files
  const docs = readDocumentsFromStorage();
  const updatedDocs = docs.map((d) =>
    d.workspaceId === id ? { ...d, workspaceId: null } : d
  );
  writeDocumentsToStorage(updatedDocs);
  writeWorkspacesToStorage(workspaces.filter((w) => w.id !== id));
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

  // Role-based access for files inside a workspace
  if (doc.workspaceId && workspace && workspace.id === doc.workspaceId) {
    const wsRole = getUserWorkspaceRole(workspace, normalized);
    if (wsRole === 'owner' || wsRole === 'admin' || wsRole === 'editor') {
      return 'edit';
    }
    if (wsRole === 'viewer') {
      return 'view';
    }
  }

  // Public files are visible (read-only) to any signed-in workspace user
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
