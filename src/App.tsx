import { useCallback, useEffect, useState } from 'react';
import {
  Document,
  DocumentFont,
  DocumentVisibility,
  PendingInvite,
  SharePermission,
  ToastMessage,
  User,
  Workspace,
  WorkspaceRole,
} from './types/document';
import {
  addDocumentAttachment,
  addWorkspaceMember,
  canUserAccessDocument,
  createDocument,
  createWorkspace,
  deleteDocument,
  deleteWorkspace,
  getDisplayUser,
  getDocuments,
  getPendingInvites,
  getPersistedActiveUserEmail,
  getSeededUsers,
  getWorkspaces,
  isUserInWorkspace,
  removeDocumentAttachment,
  removeWorkspaceMember,
  respondToDocumentInvite,
  respondToWorkspaceInvite,
  restoreDocumentVersion,
  revokeShare,
  saveDocumentVersion,
  setPersistedActiveUserEmail,
  shareDocument,
  updateDocument,
  updateDocumentVisibility,
  updateSharePermission,
  updateWorkspace,
  updateWorkspaceMemberRole,
} from './services/documentService';
import { DashboardView } from './components/DashboardView';
import { DocumentEditor } from './components/DocumentEditor';
import { ImportModal } from './components/ImportModal';
import { ShareModal } from './components/ShareModal';
import { RenameDocumentModal } from './components/RenameDocumentModal';
import { DeleteConfirmModal } from './components/DeleteConfirmModal';
import { WorkspaceModal } from './components/WorkspaceModal';
import { WorkspaceMembersModal } from './components/WorkspaceMembersModal';
import { WorkspaceView } from './components/WorkspaceView';
import { ToastContainer } from './components/ToastContainer';

export default function App() {
  const users = getSeededUsers();
  const [activeUser, setActiveUser] = useState<User>(() => {
    const email = getPersistedActiveUserEmail();
    return users.find((u) => u.email === email) ?? users[0];
  });

  const [documents, setDocuments] = useState<Document[]>([]);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [pendingInvites, setPendingInvites] = useState<PendingInvite[]>([]);
  const [isLoadingDocs, setIsLoadingDocs] = useState(true);
  const [activeDoc, setActiveDoc] = useState<Document | null>(null);
  const [activeWorkspace, setActiveWorkspace] = useState<Workspace | null>(null);

  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isCreateWorkspaceOpen, setIsCreateWorkspaceOpen] = useState(false);
  const [isCreatingWorkspace, setIsCreatingWorkspace] = useState(false);
  const [isWorkspaceMembersOpen, setIsWorkspaceMembersOpen] = useState(false);
  const [pendingDeleteWorkspace, setPendingDeleteWorkspace] = useState<Workspace | null>(null);
  const [isDeletingWorkspace, setIsDeletingWorkspace] = useState(false);

  const [shareTargetDoc, setShareTargetDoc] = useState<Document | null>(null);
  const [pendingRenameDoc, setPendingRenameDoc] = useState<Document | null>(null);
  const [isRenaming, setIsRenaming] = useState(false);
  const [pendingDeleteDoc, setPendingDeleteDoc] = useState<Document | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (type: ToastMessage['type'], message: string) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
      window.setTimeout(() => {
        dismissToast(id);
      }, 3600);
    },
    [dismissToast]
  );

  const loadDataForUser = useCallback(
    async (userEmail: string, showSkeleton = false) => {
      if (showSkeleton) setIsLoadingDocs(true);
      try {
        const [docs, wsList, invites] = await Promise.all([
          getDocuments(userEmail),
          getWorkspaces(userEmail),
          getPendingInvites(userEmail),
        ]);
        setDocuments(docs);
        setWorkspaces(wsList);
        setPendingInvites(invites);
        setActiveWorkspace((prev) => {
          if (!prev) return null;
          return wsList.find((w) => w.id === prev.id) ?? null;
        });
      } catch {
        pushToast('error', 'Failed to load workspace data.');
      } finally {
        setIsLoadingDocs(false);
      }
    },
    [pushToast]
  );

  useEffect(() => {
    void loadDataForUser(activeUser.email, true);
  }, [activeUser.email, loadDataForUser]);

  const handleSelectUser = useCallback(
    (nextUser: User) => {
      if (nextUser.email === activeUser.email) return;
      setActiveUser(nextUser);
      setPersistedActiveUserEmail(nextUser.email);

      let lostWorkspaceAccess = false;
      if (activeWorkspace && !isUserInWorkspace(activeWorkspace, nextUser.email)) {
        setActiveWorkspace(null);
        setIsWorkspaceMembersOpen(false);
        lostWorkspaceAccess = true;
      }

      if (activeDoc) {
        const docWorkspace = activeDoc.workspaceId
          ? workspaces.find((w) => w.id === activeDoc.workspaceId)
          : undefined;
        if (!canUserAccessDocument(activeDoc, nextUser.email, docWorkspace)) {
          setActiveDoc(null);
          setShareTargetDoc(null);
          pushToast(
            'info',
            `Switched to ${nextUser.name}. You don't have access to the previous document.`
          );
          return;
        }
      }

      if (lostWorkspaceAccess) {
        pushToast(
          'info',
          `Switched to ${nextUser.name}. You are not a member of the previous workspace.`
        );
      } else {
        pushToast('info', `Switched workspace user to ${nextUser.name}.`);
      }
    },
    [activeUser.email, activeDoc, activeWorkspace, workspaces, pushToast]
  );

  const handleCreateDocument = useCallback(
    async (workspaceId?: string | null) => {
      try {
        const newDoc = await createDocument({
          title: 'Untitled Document',
          contentHtml: '<p><br></p>',
          ownerEmail: activeUser.email,
          workspaceId: workspaceId ?? null,
        });
        setDocuments((prev) => [newDoc, ...prev]);
        setActiveDoc(newDoc);
        pushToast(
          'success',
          workspaceId ? 'New workspace document created.' : 'New document created.'
        );
      } catch {
        pushToast('error', 'Could not create document.');
      }
    },
    [activeUser.email, pushToast]
  );

  const handleImportFile = useCallback(
    async (payload: { title: string; contentHtml: string; fileName: string }) => {
      const targetWorkspaceId = activeWorkspace ? activeWorkspace.id : null;
      const imported = await createDocument({
        title: payload.title,
        contentHtml: payload.contentHtml,
        ownerEmail: activeUser.email,
        workspaceId: targetWorkspaceId,
      });
      setDocuments((prev) => [imported, ...prev]);
      setIsImportOpen(false);
      setActiveDoc(imported);
      pushToast(
        'success',
        activeWorkspace
          ? `Imported "${payload.fileName}" into ${activeWorkspace.name}.`
          : `Imported "${payload.fileName}".`
      );
    },
    [activeUser.email, activeWorkspace, pushToast]
  );

  const handleSaveActiveDocument = useCallback(
    async (updates: {
      title?: string;
      contentHtml?: string;
      fontFamily?: DocumentFont;
    }): Promise<Document> => {
      if (!activeDoc) {
        throw new Error('No active document.');
      }
      const updated = await updateDocument(activeDoc.id, updates, activeUser.email);
      setActiveDoc((prev) => (prev && prev.id === updated.id ? updated : prev));
      setDocuments((prev) => {
        const next = prev.map((doc) => (doc.id === updated.id ? updated : doc));
        return next.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
      });
      return updated;
    },
    [activeDoc, activeUser.email]
  );

  const handleAttachFile = useCallback(
    async (payload: {
      name: string;
      mimeType: string;
      size: number;
      dataUrl: string;
    }): Promise<Document> => {
      if (!activeDoc) {
        throw new Error('No active document.');
      }
      const updated = await addDocumentAttachment(activeDoc.id, payload, activeUser.email);
      setActiveDoc((prev) => (prev && prev.id === updated.id ? updated : prev));
      setDocuments((prev) => {
        const next = prev.map((doc) => (doc.id === updated.id ? updated : doc));
        return next.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
      });
      pushToast('success', `Attached "${payload.name}".`);
      return updated;
    },
    [activeDoc, activeUser.email, pushToast]
  );

  const handleRemoveAttachment = useCallback(
    async (attachmentId: string): Promise<Document> => {
      if (!activeDoc) {
        throw new Error('No active document.');
      }
      const removed = activeDoc.attachments?.find((a) => a.id === attachmentId);
      const updated = await removeDocumentAttachment(activeDoc.id, attachmentId, activeUser.email);
      setActiveDoc((prev) => (prev && prev.id === updated.id ? updated : prev));
      setDocuments((prev) => {
        const next = prev.map((doc) => (doc.id === updated.id ? updated : doc));
        return next.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
      });
      pushToast('info', removed ? `Removed "${removed.name}".` : 'Attachment removed.');
      return updated;
    },
    [activeDoc, activeUser.email, pushToast]
  );

  const handleSaveVersion = useCallback(
    async (note?: string): Promise<Document> => {
      if (!activeDoc) {
        throw new Error('No active document.');
      }
      const updated = await saveDocumentVersion(activeDoc.id, activeUser.email, note);
      setActiveDoc((prev) => (prev && prev.id === updated.id ? updated : prev));
      setDocuments((prev) => {
        const next = prev.map((doc) => (doc.id === updated.id ? updated : doc));
        return next.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
      });
      pushToast('success', note ? `Saved snapshot "${note}".` : 'Saved version snapshot.');
      return updated;
    },
    [activeDoc, activeUser.email, pushToast]
  );

  const handleRestoreVersion = useCallback(
    async (versionId: string): Promise<Document> => {
      if (!activeDoc) {
        throw new Error('No active document.');
      }
      const updated = await restoreDocumentVersion(activeDoc.id, versionId, activeUser.email);
      setActiveDoc((prev) => (prev && prev.id === updated.id ? updated : prev));
      setDocuments((prev) => {
        const next = prev.map((doc) => (doc.id === updated.id ? updated : doc));
        return next.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
      });
      pushToast('success', 'Restored selected version (previous state saved).');
      return updated;
    },
    [activeDoc, activeUser.email, pushToast]
  );

  const handleUpdateVisibility = useCallback(
    async (doc: Document, visibility: DocumentVisibility) => {
      try {
        const updated = await updateDocumentVisibility(doc.id, visibility, activeUser.email);
        setDocuments((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
        setActiveDoc((prev) => (prev && prev.id === updated.id ? updated : prev));
        setShareTargetDoc((prev) => (prev && prev.id === updated.id ? updated : prev));
        pushToast(
          'success',
          visibility === 'public'
            ? `"${updated.title}" is now public.`
            : `"${updated.title}" is now private.`
        );
      } catch (err) {
        pushToast(
          'error',
          err instanceof Error ? err.message : 'Unable to change document visibility.'
        );
      }
    },
    [activeUser.email, pushToast]
  );

  const handleGrantShare = useCallback(
    async (targetEmail: string, permission: SharePermission) => {
      if (!shareTargetDoc) return;
      const updated = await shareDocument(
        shareTargetDoc.id,
        targetEmail,
        activeUser.email,
        permission
      );
      setShareTargetDoc(updated);
      setActiveDoc((prev) => (prev && prev.id === updated.id ? updated : prev));
      setDocuments((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
      const targetUser = getDisplayUser(targetEmail);
      const updatedShare = updated.shares.find(
        (s) => s.email.toLowerCase() === targetEmail.trim().toLowerCase()
      );
      pushToast(
        'success',
        updatedShare?.status === 'pending'
          ? `Invitation sent to ${targetUser.name} (${permission === 'view' ? 'view only' : 'can edit'}).`
          : `Shared with ${targetUser.name} (${permission === 'view' ? 'view only' : 'can edit'}).`
      );
    },
    [shareTargetDoc, activeUser.email, pushToast]
  );

  const handleRespondToInvite = useCallback(
    async (invite: PendingInvite, action: 'accept' | 'decline') => {
      try {
        if (invite.kind === 'document') {
          await respondToDocumentInvite(invite.docId, activeUser.email, action);
          pushToast(
            action === 'accept' ? 'success' : 'info',
            action === 'accept'
              ? `Accepted invite for "${invite.title}".`
              : `Declined invite for "${invite.title}".`
          );
        } else {
          await respondToWorkspaceInvite(invite.workspaceId, activeUser.email, action);
          pushToast(
            action === 'accept' ? 'success' : 'info',
            action === 'accept'
              ? `Joined workspace "${invite.name}".`
              : `Declined invite to "${invite.name}".`
          );
        }
        await loadDataForUser(activeUser.email, false);
      } catch (err) {
        pushToast(
          'error',
          err instanceof Error ? err.message : 'Unable to respond to invitation.'
        );
      }
    },
    [activeUser.email, loadDataForUser, pushToast]
  );

  const handleUpdateSharePermission = useCallback(
    async (targetEmail: string, permission: SharePermission) => {
      if (!shareTargetDoc) return;
      const updated = await updateSharePermission(
        shareTargetDoc.id,
        targetEmail,
        activeUser.email,
        permission
      );
      setShareTargetDoc(updated);
      setActiveDoc((prev) => (prev && prev.id === updated.id ? updated : prev));
      setDocuments((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
      const targetUser = getDisplayUser(targetEmail);
      pushToast(
        'success',
        `Updated ${targetUser.name}'s access to ${permission === 'view' ? 'view only' : 'can edit'}.`
      );
    },
    [shareTargetDoc, activeUser.email, pushToast]
  );

  const handleRevokeShare = useCallback(
    async (targetEmail: string) => {
      if (!shareTargetDoc) return;
      const updated = await revokeShare(shareTargetDoc.id, targetEmail, activeUser.email);
      setShareTargetDoc(updated);
      setActiveDoc((prev) => (prev && prev.id === updated.id ? updated : prev));
      setDocuments((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
      const targetUser = getDisplayUser(targetEmail);
      pushToast('info', `Removed access for ${targetUser.name}.`);
    },
    [shareTargetDoc, activeUser.email, pushToast]
  );

  const handleConfirmRename = useCallback(
    async (newTitle: string) => {
      if (!pendingRenameDoc) return;
      setIsRenaming(true);
      try {
        const updated = await updateDocument(
          pendingRenameDoc.id,
          { title: newTitle },
          activeUser.email
        );
        setDocuments((prev) => {
          const next = prev.map((doc) => (doc.id === updated.id ? updated : doc));
          return next.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
        });
        setActiveDoc((prev) => (prev && prev.id === updated.id ? updated : prev));
        setShareTargetDoc((prev) => (prev && prev.id === updated.id ? updated : prev));
        pushToast('success', `Renamed to "${updated.title}".`);
        setPendingRenameDoc(null);
      } catch (err) {
        pushToast(
          'error',
          err instanceof Error ? err.message : 'Unable to rename document.'
        );
      } finally {
        setIsRenaming(false);
      }
    },
    [pendingRenameDoc, activeUser.email, pushToast]
  );

  const handleConfirmDelete = useCallback(async () => {
    if (!pendingDeleteDoc) return;
    setIsDeleting(true);
    try {
      await deleteDocument(pendingDeleteDoc.id, activeUser.email);
      setDocuments((prev) => prev.filter((d) => d.id !== pendingDeleteDoc.id));
      if (activeDoc?.id === pendingDeleteDoc.id) {
        setActiveDoc(null);
      }
      if (shareTargetDoc?.id === pendingDeleteDoc.id) {
        setShareTargetDoc(null);
      }
      pushToast('success', `Deleted "${pendingDeleteDoc.title}".`);
      setPendingDeleteDoc(null);
    } catch (err) {
      pushToast(
        'error',
        err instanceof Error ? err.message : 'Unable to delete document.'
      );
    } finally {
      setIsDeleting(false);
    }
  }, [pendingDeleteDoc, activeUser.email, activeDoc, shareTargetDoc, pushToast]);

  // Workspace CRUD handlers
  const handleCreateWorkspace = useCallback(
    async (input: {
      name: string;
      description: string;
      memberEmails: string[];
      memberRoles: Record<string, WorkspaceRole>;
    }) => {
      setIsCreatingWorkspace(true);
      try {
        const ws = await createWorkspace({
          name: input.name,
          description: input.description,
          ownerEmail: activeUser.email,
          memberEmails: input.memberEmails,
          memberRoles: input.memberRoles,
        });
        setWorkspaces((prev) => [ws, ...prev]);
        setIsCreateWorkspaceOpen(false);
        setActiveWorkspace(ws);
        pushToast('success', `Created workspace "${ws.name}".`);
      } finally {
        setIsCreatingWorkspace(false);
      }
    },
    [activeUser.email, pushToast]
  );

  const handleUpdateWorkspaceName = useCallback(
    async (name: string) => {
      if (!activeWorkspace) return;
      const updated = await updateWorkspace(activeWorkspace.id, { name }, activeUser.email);
      setActiveWorkspace(updated);
      setWorkspaces((prev) => prev.map((w) => (w.id === updated.id ? updated : w)));
      pushToast('success', `Workspace renamed to "${updated.name}".`);
    },
    [activeWorkspace, activeUser.email, pushToast]
  );

  const handleAddWorkspaceMember = useCallback(
    async (email: string, role: WorkspaceRole) => {
      if (!activeWorkspace) return;
      const updated = await addWorkspaceMember(activeWorkspace.id, email, activeUser.email, role);
      setActiveWorkspace(updated);
      setWorkspaces((prev) => prev.map((w) => (w.id === updated.id ? updated : w)));
      const invitedUser = getDisplayUser(email);
      pushToast(
        'success',
        `Invited ${invitedUser.name} as ${
          role === 'admin' ? 'Admin' : role === 'viewer' ? 'Viewer' : 'Editor'
        } to ${updated.name}.`
      );
    },
    [activeWorkspace, activeUser.email, pushToast]
  );

  const handleUpdateWorkspaceMemberRole = useCallback(
    async (email: string, role: WorkspaceRole) => {
      if (!activeWorkspace) return;
      const updated = await updateWorkspaceMemberRole(
        activeWorkspace.id,
        email,
        role,
        activeUser.email
      );
      setActiveWorkspace(updated);
      setWorkspaces((prev) => prev.map((w) => (w.id === updated.id ? updated : w)));
      const targetUser = getDisplayUser(email);
      pushToast(
        'success',
        `Updated ${targetUser.name} to ${
          role === 'admin' ? 'Admin' : role === 'viewer' ? 'Viewer' : 'Editor'
        }.`
      );
    },
    [activeWorkspace, activeUser.email, pushToast]
  );

  const handleRemoveWorkspaceMember = useCallback(
    async (email: string) => {
      if (!activeWorkspace) return;
      const updated = await removeWorkspaceMember(activeWorkspace.id, email, activeUser.email);
      setActiveWorkspace(updated);
      setWorkspaces((prev) => prev.map((w) => (w.id === updated.id ? updated : w)));
      const removedUser = getDisplayUser(email);
      pushToast('info', `Removed ${removedUser.name} from ${updated.name}.`);
    },
    [activeWorkspace, activeUser.email, pushToast]
  );

  const handleConfirmDeleteWorkspace = useCallback(async () => {
    if (!pendingDeleteWorkspace) return;
    setIsDeletingWorkspace(true);
    try {
      await deleteWorkspace(pendingDeleteWorkspace.id, activeUser.email);
      setWorkspaces((prev) => prev.filter((w) => w.id !== pendingDeleteWorkspace.id));
      setDocuments((prev) =>
        prev.map((d) =>
          d.workspaceId === pendingDeleteWorkspace.id ? { ...d, workspaceId: null } : d
        )
      );
      if (activeWorkspace?.id === pendingDeleteWorkspace.id) {
        setActiveWorkspace(null);
      }
      pushToast('success', `Deleted workspace "${pendingDeleteWorkspace.name}".`);
      setPendingDeleteWorkspace(null);
    } catch (err) {
      pushToast(
        'error',
        err instanceof Error ? err.message : 'Unable to delete workspace.'
      );
    } finally {
      setIsDeletingWorkspace(false);
    }
  }, [pendingDeleteWorkspace, activeUser.email, activeWorkspace, pushToast]);

  const handleBackFromEditor = useCallback(() => {
    setActiveDoc(null);
    setShareTargetDoc(null);
    void loadDataForUser(activeUser.email, false);
  }, [activeUser.email, loadDataForUser]);

  const handleBackFromWorkspace = useCallback(() => {
    setActiveWorkspace(null);
    setIsWorkspaceMembersOpen(false);
    void loadDataForUser(activeUser.email, false);
  }, [activeUser.email, loadDataForUser]);

  const activeDocWorkspace = activeDoc?.workspaceId
    ? workspaces.find((w) => w.id === activeDoc.workspaceId)
    : undefined;

  const shareTargetWorkspace = shareTargetDoc?.workspaceId
    ? workspaces.find((w) => w.id === shareTargetDoc.workspaceId)
    : undefined;

  const activeWorkspaceDocs = activeWorkspace
    ? documents.filter((d) => d.workspaceId === activeWorkspace.id)
    : [];

  return (
    <>
      {activeDoc ? (
        <DocumentEditor
          document={activeDoc}
          workspace={activeDocWorkspace}
          backLabel={activeWorkspace ? activeWorkspace.name : 'Dashboard'}
          activeUser={activeUser}
          users={users}
          onSelectUser={handleSelectUser}
          onBack={handleBackFromEditor}
          onSaveDocument={handleSaveActiveDocument}
          onAttachFile={handleAttachFile}
          onRemoveAttachment={handleRemoveAttachment}
          onSaveVersion={handleSaveVersion}
          onRestoreVersion={handleRestoreVersion}
          onNotify={pushToast}
          onOpenShare={() => setShareTargetDoc(activeDoc)}
        />
      ) : activeWorkspace ? (
        <WorkspaceView
          workspace={activeWorkspace}
          documents={activeWorkspaceDocs}
          activeUser={activeUser}
          users={users}
          onSelectUser={handleSelectUser}
          onBack={handleBackFromWorkspace}
          onUpdateWorkspaceName={handleUpdateWorkspaceName}
          onOpenMembers={() => setIsWorkspaceMembersOpen(true)}
          onCreateDocument={() => void handleCreateDocument(activeWorkspace.id)}
          onOpenImport={() => setIsImportOpen(true)}
          onOpenDocument={(doc) => setActiveDoc(doc)}
          onRenameDocument={(doc) => setPendingRenameDoc(doc)}
          onShareDocument={(doc) => setShareTargetDoc(doc)}
          onUpdateVisibility={(doc, visibility) => void handleUpdateVisibility(doc, visibility)}
          onDeleteDocument={(doc) => setPendingDeleteDoc(doc)}
        />
      ) : (
        <DashboardView
          activeUser={activeUser}
          users={users}
          documents={documents}
          workspaces={workspaces}
          pendingInvites={pendingInvites}
          isLoading={isLoadingDocs}
          onSelectUser={handleSelectUser}
          onCreateDocument={() => void handleCreateDocument(null)}
          onOpenImport={() => setIsImportOpen(true)}
          onOpenDocument={(doc) => setActiveDoc(doc)}
          onRenameDocument={(doc) => setPendingRenameDoc(doc)}
          onShareDocument={(doc) => setShareTargetDoc(doc)}
          onUpdateVisibility={(doc, visibility) => void handleUpdateVisibility(doc, visibility)}
          onDeleteDocument={(doc) => setPendingDeleteDoc(doc)}
          onCreateWorkspace={() => setIsCreateWorkspaceOpen(true)}
          onOpenWorkspace={(ws) => setActiveWorkspace(ws)}
          onRespondToInvite={handleRespondToInvite}
        />
      )}

      <ImportModal
        isOpen={isImportOpen}
        targetWorkspaceName={activeWorkspace?.name}
        onClose={() => setIsImportOpen(false)}
        onImport={handleImportFile}
      />

      <WorkspaceModal
        isOpen={isCreateWorkspaceOpen}
        activeUser={activeUser}
        allUsers={users}
        isCreating={isCreatingWorkspace}
        onClose={() => {
          if (!isCreatingWorkspace) setIsCreateWorkspaceOpen(false);
        }}
        onCreate={handleCreateWorkspace}
      />

      {activeWorkspace && (
        <WorkspaceMembersModal
          isOpen={isWorkspaceMembersOpen}
          workspace={activeWorkspace}
          activeUser={activeUser}
          allUsers={users}
          onClose={() => setIsWorkspaceMembersOpen(false)}
          onAddMember={handleAddWorkspaceMember}
          onUpdateMemberRole={handleUpdateWorkspaceMemberRole}
          onRemoveMember={handleRemoveWorkspaceMember}
          onRequestDeleteWorkspace={() => setPendingDeleteWorkspace(activeWorkspace)}
        />
      )}

      {shareTargetDoc && (
        <ShareModal
          isOpen={Boolean(shareTargetDoc)}
          document={shareTargetDoc}
          workspace={shareTargetWorkspace}
          activeUser={activeUser}
          allUsers={users}
          onClose={() => setShareTargetDoc(null)}
          onGrantShare={handleGrantShare}
          onUpdateSharePermission={handleUpdateSharePermission}
          onRevokeShare={handleRevokeShare}
          onRequestDelete={() => setPendingDeleteDoc(shareTargetDoc)}
        />
      )}

      <RenameDocumentModal
        isOpen={Boolean(pendingRenameDoc)}
        currentTitle={pendingRenameDoc?.title || ''}
        isSaving={isRenaming}
        onCancel={() => {
          if (!isRenaming) setPendingRenameDoc(null);
        }}
        onConfirm={(newTitle) => void handleConfirmRename(newTitle)}
      />

      <DeleteConfirmModal
        isOpen={Boolean(pendingDeleteDoc)}
        documentTitle={pendingDeleteDoc?.title || ''}
        isDeleting={isDeleting}
        onCancel={() => {
          if (!isDeleting) setPendingDeleteDoc(null);
        }}
        onConfirm={() => void handleConfirmDelete()}
      />

      <DeleteConfirmModal
        isOpen={Boolean(pendingDeleteWorkspace)}
        documentTitle={pendingDeleteWorkspace?.name || ''}
        title="Delete workspace?"
        description={
          pendingDeleteWorkspace
            ? `"${pendingDeleteWorkspace.name}" will be removed. Documents inside this workspace will NOT be deleted — they will stay in their owners' personal document lists.`
            : undefined
        }
        confirmLabel="Delete workspace"
        isDeleting={isDeletingWorkspace}
        onCancel={() => {
          if (!isDeletingWorkspace) setPendingDeleteWorkspace(null);
        }}
        onConfirm={() => void handleConfirmDeleteWorkspace()}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}
