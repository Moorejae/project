import { useCallback, useEffect, useState } from 'react';
import { Document, DocumentFont, ToastMessage, User } from './types/document';
import {
  canUserAccessDocument,
  createDocument,
  deleteDocument,
  getDisplayUser,
  getDocuments,
  getPersistedActiveUserEmail,
  getSeededUsers,
  revokeShare,
  setPersistedActiveUserEmail,
  shareDocument,
  updateDocument,
} from './services/documentService';
import { DashboardView } from './components/DashboardView';
import { DocumentEditor } from './components/DocumentEditor';
import { ImportModal } from './components/ImportModal';
import { ShareModal } from './components/ShareModal';
import { RenameDocumentModal } from './components/RenameDocumentModal';
import { DeleteConfirmModal } from './components/DeleteConfirmModal';
import { ToastContainer } from './components/ToastContainer';

export default function App() {
  const users = getSeededUsers();
  const [activeUser, setActiveUser] = useState<User>(() => {
    const email = getPersistedActiveUserEmail();
    return users.find((u) => u.email === email) ?? users[0];
  });

  const [documents, setDocuments] = useState<Document[]>([]);
  const [isLoadingDocs, setIsLoadingDocs] = useState(true);
  const [activeDoc, setActiveDoc] = useState<Document | null>(null);

  const [isImportOpen, setIsImportOpen] = useState(false);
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

  const loadDocumentsForUser = useCallback(
    async (userEmail: string, showSkeleton = false) => {
      if (showSkeleton) setIsLoadingDocs(true);
      try {
        const docs = await getDocuments(userEmail);
        setDocuments(docs);
      } catch {
        pushToast('error', 'Failed to load workspace documents.');
      } finally {
        setIsLoadingDocs(false);
      }
    },
    [pushToast]
  );

  useEffect(() => {
    void loadDocumentsForUser(activeUser.email, true);
  }, [activeUser.email, loadDocumentsForUser]);

  const handleSelectUser = useCallback(
    (nextUser: User) => {
      if (nextUser.email === activeUser.email) return;
      setActiveUser(nextUser);
      setPersistedActiveUserEmail(nextUser.email);

      if (activeDoc && !canUserAccessDocument(activeDoc, nextUser.email)) {
        setActiveDoc(null);
        setShareTargetDoc(null);
        pushToast(
          'info',
          `Switched to ${nextUser.name}. You don't have access to the previous document.`
        );
      } else {
        pushToast('info', `Switched workspace user to ${nextUser.name}.`);
      }
    },
    [activeUser.email, activeDoc, pushToast]
  );

  const handleCreateDocument = useCallback(async () => {
    try {
      const newDoc = await createDocument({
        title: 'Untitled Document',
        contentHtml: '<p><br></p>',
        ownerEmail: activeUser.email,
      });
      setDocuments((prev) => [newDoc, ...prev]);
      setActiveDoc(newDoc);
      pushToast('success', 'New document created.');
    } catch {
      pushToast('error', 'Could not create document.');
    }
  }, [activeUser.email, pushToast]);

  const handleImportFile = useCallback(
    async (payload: { title: string; contentHtml: string; fileName: string }) => {
      const imported = await createDocument({
        title: payload.title,
        contentHtml: payload.contentHtml,
        ownerEmail: activeUser.email,
      });
      setDocuments((prev) => [imported, ...prev]);
      setIsImportOpen(false);
      setActiveDoc(imported);
      pushToast('success', `Imported "${payload.fileName}".`);
    },
    [activeUser.email, pushToast]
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
      const updated = await updateDocument(activeDoc.id, updates);
      setActiveDoc((prev) => (prev && prev.id === updated.id ? updated : prev));
      setDocuments((prev) => {
        const next = prev.map((doc) => (doc.id === updated.id ? updated : doc));
        return next.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
      });
      return updated;
    },
    [activeDoc]
  );

  const handleGrantShare = useCallback(
    async (targetEmail: string) => {
      if (!shareTargetDoc) return;
      const updated = await shareDocument(shareTargetDoc.id, targetEmail, activeUser.email);
      setShareTargetDoc(updated);
      setActiveDoc((prev) => (prev && prev.id === updated.id ? updated : prev));
      setDocuments((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
      const targetUser = getDisplayUser(targetEmail);
      pushToast('success', `Shared with ${targetUser.name}.`);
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
        const updated = await updateDocument(pendingRenameDoc.id, { title: newTitle });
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
    [pendingRenameDoc, pushToast]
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

  const handleBackToDashboard = useCallback(() => {
    setActiveDoc(null);
    setShareTargetDoc(null);
    void loadDocumentsForUser(activeUser.email, false);
  }, [activeUser.email, loadDocumentsForUser]);

  return (
    <>
      {activeDoc ? (
        <DocumentEditor
          document={activeDoc}
          activeUser={activeUser}
          users={users}
          onSelectUser={handleSelectUser}
          onBack={handleBackToDashboard}
          onSaveDocument={handleSaveActiveDocument}
          onOpenShare={() => setShareTargetDoc(activeDoc)}
        />
      ) : (
        <DashboardView
          activeUser={activeUser}
          users={users}
          documents={documents}
          isLoading={isLoadingDocs}
          onSelectUser={handleSelectUser}
          onCreateDocument={() => void handleCreateDocument()}
          onOpenImport={() => setIsImportOpen(true)}
          onOpenDocument={(doc) => setActiveDoc(doc)}
          onRenameDocument={(doc) => setPendingRenameDoc(doc)}
          onShareDocument={(doc) => setShareTargetDoc(doc)}
          onDeleteDocument={(doc) => setPendingDeleteDoc(doc)}
        />
      )}

      <ImportModal
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        onImport={handleImportFile}
      />

      {shareTargetDoc && (
        <ShareModal
          isOpen={Boolean(shareTargetDoc)}
          document={shareTargetDoc}
          activeUser={activeUser}
          allUsers={users}
          onClose={() => setShareTargetDoc(null)}
          onGrantShare={handleGrantShare}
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

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}
