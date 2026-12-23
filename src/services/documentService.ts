import {
  CreateDocumentInput,
  Document,
  DocumentShare,
  UpdateDocumentInput,
  User,
} from '../types/document';

const STORAGE_KEY = 'ajaia_docs_records_v1';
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

function createSeedDocuments(): Document[] {
  const now = Date.now();
  const twoHoursAgo = new Date(now - 2 * 60 * 60 * 1000).toISOString();
  const oneDayAgo = new Date(now - 26 * 60 * 60 * 1000).toISOString();
  const threeDaysAgo = new Date(now - 72 * 60 * 60 * 1000).toISOString();
  const fiveDaysAgo = new Date(now - 120 * 60 * 60 * 1000).toISOString();

  return [
    {
      id: 'doc-q1-product-brief',
      title: 'Q1 Collaborative Workspace Roadmap',
      ownerEmail: 'alice@ajaia.test',
      shares: [
        {
          email: 'bob@ajaia.test',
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
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(docs));
}

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `doc-${crypto.randomUUID()}`;
  }
  return `doc-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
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
 * Retrieves all documents accessible to the given user (owned or shared with them),
 * sorted by most recently updated first.
 */
export async function getDocuments(userEmail?: string): Promise<Document[]> {
  await delay(40);
  const docs = readDocumentsFromStorage();
  const sorted = [...docs].sort(
    (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)
  );
  if (!userEmail) return sorted;

  const normalized = userEmail.toLowerCase();
  return sorted.filter(
    (doc) =>
      doc.ownerEmail.toLowerCase() === normalized ||
      doc.shares.some((share) => share.email.toLowerCase() === normalized)
  );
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
    id: generateId(),
    title: input.title.trim() || 'Untitled Document',
    contentHtml: input.contentHtml ?? '<p><br></p>',
    fontFamily: input.fontFamily ?? 'sans',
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
 * Updates an existing document's title, contentHtml, and/or fontFamily.
 */
export async function updateDocument(
  id: string,
  updates: UpdateDocumentInput
): Promise<Document> {
  await delay(120);
  const docs = readDocumentsFromStorage();
  const index = docs.findIndex((doc) => doc.id === id);
  if (index === -1) {
    throw new Error('Document not found.');
  }

  const current = docs[index];
  const updated: Document = {
    ...current,
    ...(updates.title !== undefined ? { title: updates.title.trim() } : {}),
    ...(updates.contentHtml !== undefined ? { contentHtml: updates.contentHtml } : {}),
    ...(updates.fontFamily !== undefined ? { fontFamily: updates.fontFamily } : {}),
    updatedAt: new Date().toISOString(),
  };

  docs[index] = updated;
  writeDocumentsToStorage(docs);
  return updated;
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
 * Grants access to a document for a collaborator email.
 */
export async function shareDocument(
  id: string,
  targetEmail: string,
  grantedByEmail: string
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

  const alreadyShared = doc.shares.some(
    (s) => s.email.toLowerCase() === normalizedTarget
  );
  if (alreadyShared) {
    return doc;
  }

  const newShare: DocumentShare = {
    email: normalizedTarget,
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

export function canUserAccessDocument(doc: Document, userEmail: string): boolean {
  const normalized = userEmail.toLowerCase();
  return (
    doc.ownerEmail.toLowerCase() === normalized ||
    doc.shares.some((s) => s.email.toLowerCase() === normalized)
  );
}
