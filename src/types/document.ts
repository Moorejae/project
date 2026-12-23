export type AvatarColor = 'indigo' | 'emerald' | 'amber' | 'slate';
export type DocumentFont = 'sans' | 'serif' | 'mono';
export type SharePermission = 'edit' | 'view';
export type DocumentVisibility = 'private' | 'public';
export type InviteStatus = 'pending' | 'accepted' | 'declined';

export interface User {
  email: string;
  name: string;
  initials: string;
  color: AvatarColor;
  role?: string;
}

export interface DocumentShare {
  email: string;
  permission?: SharePermission;
  status?: InviteStatus;
  grantedAt: string;
  grantedBy: string;
}

export interface Workspace {
  id: string;
  name: string;
  description?: string;
  ownerEmail: string;
  memberEmails: string[];
  pendingMemberEmails?: string[];
  createdAt: string;
  updatedAt: string;
}

export type PendingInvite =
  | {
      kind: 'document';
      id: string;
      docId: string;
      title: string;
      invitedBy: string;
      invitedAt: string;
      permission: SharePermission;
    }
  | {
      kind: 'workspace';
      id: string;
      workspaceId: string;
      name: string;
      description?: string;
      invitedBy: string;
      invitedAt: string;
    };

export interface CreateWorkspaceInput {
  name: string;
  description?: string;
  ownerEmail: string;
  memberEmails?: string[];
}

export interface UpdateWorkspaceInput {
  name?: string;
  description?: string;
}

export interface DocumentAttachment {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  dataUrl: string;
  uploadedAt: string;
  uploadedBy: string;
}

export interface Document {
  id: string;
  title: string;
  contentHtml: string;
  fontFamily?: DocumentFont;
  visibility?: DocumentVisibility;
  workspaceId?: string | null;
  attachments?: DocumentAttachment[];
  ownerEmail: string;
  shares: DocumentShare[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateDocumentInput {
  title: string;
  contentHtml?: string;
  fontFamily?: DocumentFont;
  visibility?: DocumentVisibility;
  workspaceId?: string | null;
  attachments?: DocumentAttachment[];
  ownerEmail: string;
  shares?: DocumentShare[];
}

export interface UpdateDocumentInput {
  title?: string;
  contentHtml?: string;
  fontFamily?: DocumentFont;
  visibility?: DocumentVisibility;
  workspaceId?: string | null;
  attachments?: DocumentAttachment[];
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}
