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
  const [isShareOpen, setIsShareOpen] = useState(false);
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
        setIsShareOpen(false);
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
      if (!activeDoc) return;
      const updated = await shareDocument(activeDoc.id, targetEmail, activeUser.email);
      setActiveDoc(updated);
      setDocuments((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
      const targetUser = getDisplayUser(targetEmail);
      pushToast('success', `Shared with ${targetUser.name}.`);
    },
    [activeDoc, activeUser.email, pushToast]
  );

  const handleRevokeShare = useCallback(
    async (targetEmail: string) => {
      if (!activeDoc) return;
      const updated = await revokeShare(activeDoc.id, targetEmail, activeUser.email);
      setActiveDoc(updated);
      setDocuments((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
      const targetUser = getDisplayUser(targetEmail);
      pushToast('info', `Removed access for ${targetUser.name}.`);
    },
    [activeDoc, activeUser.email, pushToast]
  );

  const handleConfirmDelete = useCallback(async () => {
    if (!pendingDeleteDoc) return;
    setIsDeleting(true);
    try {
      await deleteDocument(pendingDeleteDoc.id, activeUser.email);
      setDocuments((prev) => prev.filter((d) => d.id !== pendingDeleteDoc.id));
      if (activeDoc?.id === pendingDeleteDoc.id) {
        setActiveDoc(null);
        setIsShareOpen(false);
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
  }, [pendingDeleteDoc, activeUser.email, activeDoc, pushToast]);

  const handleBackToDashboard = useCallback(() => {
    setActiveDoc(null);
    setIsShareOpen(false);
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
          onOpenShare={() => setIsShareOpen(true)}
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
          onDeleteDocument={(doc) => setPendingDeleteDoc(doc)}
        />
      )}

      <ImportModal
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        onImport={handleImportFile}
      />

      {activeDoc && (
        <ShareModal
          isOpen={isShareOpen}
          document={activeDoc}
          activeUser={activeUser}
          allUsers={users}
          onClose={() => setIsShareOpen(false)}
          onGrantShare={handleGrantShare}
          onRevokeShare={handleRevokeShare}
          onRequestDelete={() => setPendingDeleteDoc(activeDoc)}
        />
      )}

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
