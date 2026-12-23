import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canContributeToWorkspace,
  canManageWorkspace,
  canUserAccessDocument,
  canUserEditDocument,
  getUserDocumentPermission,
  getUserWorkspaceRole,
  isUserInWorkspace,
} from '../services/documentService';
import type { Document, Workspace } from '../types/document';

const sampleDoc: Document = {
  id: 'doc-1',
  title: 'Team Spec',
  contentHtml: '<p>Hello</p>',
  visibility: 'private',
  ownerEmail: 'alice@ajaia.test',
  shares: [
    {
      email: 'bob@ajaia.test',
      permission: 'edit',
      grantedAt: '2026-12-23T10:00:00Z',
      grantedBy: 'alice@ajaia.test',
    },
    {
      email: 'charlie@ajaia.test',
      permission: 'view',
      grantedAt: '2026-12-23T10:05:00Z',
      grantedBy: 'alice@ajaia.test',
    },
    {
      email: 'legacy@ajaia.test',
      grantedAt: '2026-12-23T10:10:00Z',
      grantedBy: 'alice@ajaia.test',
    },
  ],
  createdAt: '2026-12-23T09:00:00Z',
  updatedAt: '2026-12-23T10:10:00Z',
};

const sampleWorkspace: Workspace = {
  id: 'ws-1',
  name: 'Design Team',
  ownerEmail: 'alice@ajaia.test',
  memberEmails: ['charlie@ajaia.test'],
  createdAt: '2026-12-23T08:00:00Z',
  updatedAt: '2026-12-23T09:00:00Z',
};

test('getUserDocumentPermission distinguishes owner, edit, view, legacy, and none', () => {
  assert.equal(getUserDocumentPermission(sampleDoc, 'alice@ajaia.test'), 'owner');
  assert.equal(getUserDocumentPermission(sampleDoc, 'bob@ajaia.test'), 'edit');
  assert.equal(getUserDocumentPermission(sampleDoc, 'charlie@ajaia.test'), 'view');
  assert.equal(getUserDocumentPermission(sampleDoc, 'legacy@ajaia.test'), 'edit');
  assert.equal(getUserDocumentPermission(sampleDoc, 'stranger@ajaia.test'), 'none');
});

test('canUserEditDocument grants editing only to owner and edit collaborators', () => {
  assert.equal(canUserEditDocument(sampleDoc, 'alice@ajaia.test'), true);
  assert.equal(canUserEditDocument(sampleDoc, 'bob@ajaia.test'), true);
  assert.equal(canUserEditDocument(sampleDoc, 'charlie@ajaia.test'), false);
  assert.equal(canUserAccessDocument(sampleDoc, 'charlie@ajaia.test'), true);
  assert.equal(canUserEditDocument(sampleDoc, 'stranger@ajaia.test'), false);
  assert.equal(canUserAccessDocument(sampleDoc, 'stranger@ajaia.test'), false);
});

test('public document is viewable by all users but only editable by owner/edit shares', () => {
  const publicDoc: Document = { ...sampleDoc, visibility: 'public', shares: [] };
  assert.equal(getUserDocumentPermission(publicDoc, 'charlie@ajaia.test'), 'view');
  assert.equal(canUserAccessDocument(publicDoc, 'charlie@ajaia.test'), true);
  assert.equal(canUserEditDocument(publicDoc, 'charlie@ajaia.test'), false);
  assert.equal(canUserEditDocument(publicDoc, 'alice@ajaia.test'), true);
});

test('workspace documents are visible and editable to all workspace members', () => {
  const wsDoc: Document = {
    id: 'doc-ws',
    title: 'Workspace Spec',
    contentHtml: '<p>Shared</p>',
    visibility: 'private',
    workspaceId: 'ws-1',
    ownerEmail: 'alice@ajaia.test',
    shares: [],
    createdAt: '2026-12-23T09:00:00Z',
    updatedAt: '2026-12-23T09:00:00Z',
  };

  assert.equal(isUserInWorkspace(sampleWorkspace, 'alice@ajaia.test'), true);
  assert.equal(isUserInWorkspace(sampleWorkspace, 'charlie@ajaia.test'), true);
  assert.equal(isUserInWorkspace(sampleWorkspace, 'bob@ajaia.test'), false);

  assert.equal(getUserDocumentPermission(wsDoc, 'charlie@ajaia.test', sampleWorkspace), 'edit');
  assert.equal(canUserAccessDocument(wsDoc, 'charlie@ajaia.test', sampleWorkspace), true);
  assert.equal(canUserEditDocument(wsDoc, 'charlie@ajaia.test', sampleWorkspace), true);
  assert.equal(canUserAccessDocument(wsDoc, 'bob@ajaia.test', sampleWorkspace), false);
});

test('pending and declined document shares do not grant access until accepted', () => {
  const invitedDoc: Document = {
    ...sampleDoc,
    shares: [
      {
        email: 'bob@ajaia.test',
        permission: 'edit',
        status: 'pending',
        grantedAt: '2026-12-23T10:00:00Z',
        grantedBy: 'alice@ajaia.test',
      },
      {
        email: 'charlie@ajaia.test',
        permission: 'view',
        status: 'declined',
        grantedAt: '2026-12-23T10:05:00Z',
        grantedBy: 'alice@ajaia.test',
      },
      {
        email: 'dana@ajaia.test',
        permission: 'view',
        status: 'accepted',
        grantedAt: '2026-12-23T10:10:00Z',
        grantedBy: 'alice@ajaia.test',
      },
    ],
  };

  assert.equal(getUserDocumentPermission(invitedDoc, 'bob@ajaia.test'), 'none');
  assert.equal(canUserAccessDocument(invitedDoc, 'bob@ajaia.test'), false);
  assert.equal(getUserDocumentPermission(invitedDoc, 'charlie@ajaia.test'), 'none');
  assert.equal(canUserAccessDocument(invitedDoc, 'charlie@ajaia.test'), false);
  assert.equal(getUserDocumentPermission(invitedDoc, 'dana@ajaia.test'), 'view');
  assert.equal(canUserAccessDocument(invitedDoc, 'dana@ajaia.test'), true);
});

test('pending workspace invitees are not members until they accept', () => {
  const wsWithPending: Workspace = {
    ...sampleWorkspace,
    pendingMemberEmails: ['bob@ajaia.test'],
  };
  assert.equal(isUserInWorkspace(wsWithPending, 'bob@ajaia.test'), false);
  assert.equal(isUserInWorkspace(wsWithPending, 'charlie@ajaia.test'), true);
});

test('workspace RBAC enforces owner, admin, editor, and viewer permissions', () => {
  const rbacWs: Workspace = {
    id: 'ws-rbac',
    name: 'Engineering',
    ownerEmail: 'alice@ajaia.test',
    memberEmails: ['admin@ajaia.test', 'editor@ajaia.test', 'viewer@ajaia.test'],
    memberRoles: {
      'admin@ajaia.test': 'admin',
      'editor@ajaia.test': 'editor',
      'viewer@ajaia.test': 'viewer',
    },
    createdAt: '2026-12-23T08:00:00Z',
    updatedAt: '2026-12-23T09:00:00Z',
  };

  const wsDoc: Document = {
    id: 'doc-rbac',
    title: 'Architecture',
    contentHtml: '<p>Specs</p>',
    visibility: 'private',
    workspaceId: 'ws-rbac',
    ownerEmail: 'alice@ajaia.test',
    shares: [],
    createdAt: '2026-12-23T09:00:00Z',
    updatedAt: '2026-12-23T09:00:00Z',
  };

  assert.equal(getUserWorkspaceRole(rbacWs, 'alice@ajaia.test'), 'owner');
  assert.equal(getUserWorkspaceRole(rbacWs, 'admin@ajaia.test'), 'admin');
  assert.equal(getUserWorkspaceRole(rbacWs, 'editor@ajaia.test'), 'editor');
  assert.equal(getUserWorkspaceRole(rbacWs, 'viewer@ajaia.test'), 'viewer');

  assert.equal(canManageWorkspace(rbacWs, 'alice@ajaia.test'), true);
  assert.equal(canManageWorkspace(rbacWs, 'admin@ajaia.test'), true);
  assert.equal(canManageWorkspace(rbacWs, 'editor@ajaia.test'), false);
  assert.equal(canManageWorkspace(rbacWs, 'viewer@ajaia.test'), false);

  assert.equal(canContributeToWorkspace(rbacWs, 'editor@ajaia.test'), true);
  assert.equal(canContributeToWorkspace(rbacWs, 'viewer@ajaia.test'), false);

  assert.equal(getUserDocumentPermission(wsDoc, 'admin@ajaia.test', rbacWs), 'edit');
  assert.equal(getUserDocumentPermission(wsDoc, 'editor@ajaia.test', rbacWs), 'edit');
  assert.equal(getUserDocumentPermission(wsDoc, 'viewer@ajaia.test', rbacWs), 'view');
  assert.equal(canUserEditDocument(wsDoc, 'viewer@ajaia.test', rbacWs), false);
  assert.equal(canUserAccessDocument(wsDoc, 'viewer@ajaia.test', rbacWs), true);
});
