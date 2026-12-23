export type AvatarColor = 'indigo' | 'emerald' | 'amber' | 'slate';
export type DocumentFont = 'sans' | 'serif' | 'mono';

export interface User {
  email: string;
  name: string;
  initials: string;
  color: AvatarColor;
  role?: string;
}

export interface DocumentShare {
  email: string;
  grantedAt: string;
  grantedBy: string;
}

export interface Document {
  id: string;
  title: string;
  contentHtml: string;
  fontFamily?: DocumentFont;
  ownerEmail: string;
  shares: DocumentShare[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateDocumentInput {
  title: string;
  contentHtml?: string;
  fontFamily?: DocumentFont;
  ownerEmail: string;
  shares?: DocumentShare[];
}

export interface UpdateDocumentInput {
  title?: string;
  contentHtml?: string;
  fontFamily?: DocumentFont;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}
