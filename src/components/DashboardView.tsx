import { useMemo, useState } from 'react';
import {
  ArrowRight,
  FileText,
  FolderKanban,
  FolderOpen,
  Plus,
  Search,
  Upload,
  Users,
} from 'lucide-react';
import { Document, DocumentVisibility, User, Workspace } from '../types/document';
import { getDisplayUser, getUserDocumentPermission } from '../services/documentService';
import { extractPreviewSnippet, formatRelativeTimestamp } from '../utils/markdown';
import { AvatarBadge } from './AvatarBadge';
import { DocumentCard } from './DocumentCard';
import { UserSwitcher } from './UserSwitcher';

interface DashboardViewProps {
  activeUser: User;
  users: User[];
  documents: Document[];
  workspaces: Workspace[];
  isLoading: boolean;
  onSelectUser: (user: User) => void;
  onCreateDocument: () => void;
  onOpenImport: () => void;
  onOpenDocument: (doc: Document) => void;
  onRenameDocument: (doc: Document) => void;
  onShareDocument: (doc: Document) => void;
  onUpdateVisibility: (doc: Document, visibility: DocumentVisibility) => void;
  onDeleteDocument: (doc: Document) => void;
  onCreateWorkspace: () => void;
  onOpenWorkspace: (workspace: Workspace) => void;
}

type DashboardTab = 'all' | 'owned' | 'shared' | 'workspaces';

export function DashboardView({
  activeUser,
  users,
  documents,
  workspaces,
  isLoading,
  onSelectUser,
  onCreateDocument,
  onOpenImport,
  onOpenDocument,
  onRenameDocument,
  onShareDocument,
  onUpdateVisibility,
  onDeleteDocument,
  onCreateWorkspace,
  onOpenWorkspace,
}: DashboardViewProps) {
  const [activeTab, setActiveTab] = useState<DashboardTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [openMenuDocId, setOpenMenuDocId] = useState<string | null>(null);

  const workspaceMap = useMemo(() => {
    const map = new Map<string, Workspace>();
    for (const ws of workspaces) {
      map.set(ws.id, ws);
    }
    return map;
  }, [workspaces]);

  const workspaceDocCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const doc of documents) {
      if (doc.workspaceId) {
        counts.set(doc.workspaceId, (counts.get(doc.workspaceId) ?? 0) + 1);
      }
    }
    return counts;
  }, [documents]);

  const { myDocs, sharedDocs, filteredWorkspaces } = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const matchesDocQuery = (doc: Document) => {
      if (!query) return true;
      const snippet = extractPreviewSnippet(doc.contentHtml, 400).toLowerCase();
      const wsName = doc.workspaceId ? workspaceMap.get(doc.workspaceId)?.name.toLowerCase() ?? '' : '';
      return (
        doc.title.toLowerCase().includes(query) ||
        snippet.includes(query) ||
        doc.ownerEmail.toLowerCase().includes(query) ||
        wsName.includes(query)
      );
    };

    const owned: Document[] = [];
    const shared: Document[] = [];

    for (const doc of documents) {
      if (!matchesDocQuery(doc)) continue;
      const ws = doc.workspaceId ? workspaceMap.get(doc.workspaceId) : undefined;
      const perm = getUserDocumentPermission(doc, activeUser.email, ws);
      if (perm === 'owner') {
        owned.push(doc);
      } else if (perm !== 'none') {
        shared.push(doc);
      }
    }

    const matchingWorkspaces = workspaces.filter((ws) => {
      if (!query) return true;
      return (
        ws.name.toLowerCase().includes(query) ||
        (ws.description ?? '').toLowerCase().includes(query)
      );
    });

    return { myDocs: owned, sharedDocs: shared, filteredWorkspaces: matchingWorkspaces };
  }, [documents, workspaces, workspaceMap, activeUser.email, searchQuery]);

  const { totalOwned, totalShared } = useMemo(() => {
    let ownedCount = 0;
    let sharedCount = 0;
    for (const doc of documents) {
      const ws = doc.workspaceId ? workspaceMap.get(doc.workspaceId) : undefined;
      const perm = getUserDocumentPermission(doc, activeUser.email, ws);
      if (perm === 'owner') ownedCount += 1;
      else if (perm !== 'none') sharedCount += 1;
    }
    return { totalOwned: ownedCount, totalShared: sharedCount };
  }, [documents, workspaceMap, activeUser.email]);

  const renderSkeletonGrid = () => (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {[0, 1, 2].map((idx) => (
        <div
          key={idx}
          className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 animate-pulse"
        >
          <div className="h-5 w-16 rounded bg-slate-100" />
          <div className="h-5 w-3/4 rounded bg-slate-100" />
          <div className="space-y-1.5">
            <div className="h-3.5 w-full rounded bg-slate-100" />
            <div className="h-3.5 w-2/3 rounded bg-slate-100" />
          </div>
          <div className="pt-3 border-t border-slate-100 flex justify-between">
            <div className="h-3.5 w-24 rounded bg-slate-100" />
            <div className="h-4 w-16 rounded-full bg-slate-100" />
          </div>
        </div>
      ))}
    </div>
  );

  const renderWorkspaceCard = (ws: Workspace) => {
    const ownerUser = getDisplayUser(ws.ownerEmail);
    const memberUsers = [ownerUser, ...ws.memberEmails.map((email) => getDisplayUser(email))];
    const docCount = workspaceDocCounts.get(ws.id) ?? 0;

    return (
      <article
        key={ws.id}
        className="group relative flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 transition-all duration-150 hover:border-slate-300 hover:shadow-md hover:shadow-slate-900/5"
      >
        <div>
          <div className="flex items-start justify-between gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-indigo-100 bg-indigo-50 text-indigo-600">
              <FolderKanban className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="flex items-center -space-x-0.5" aria-label={`${memberUsers.length} members`}>
              {memberUsers.slice(0, 4).map((member) => (
                <div key={member.email} className="rounded-full ring-2 ring-white">
                  <AvatarBadge user={member} size="xs" />
                </div>
              ))}
              {memberUsers.length > 4 && (
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-slate-200 text-[10px] font-semibold text-slate-700 ring-2 ring-white">
                  +{memberUsers.length - 4}
                </span>
              )}
            </div>
          </div>

          <h3 className="mt-3.5 text-[15px] font-semibold text-slate-900 leading-snug tracking-tight">
            <button
              type="button"
              onClick={() => onOpenWorkspace(ws)}
              className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 rounded-sm after:absolute after:inset-0 after:rounded-xl after:content-[''] group-hover:text-indigo-700 transition-colors line-clamp-1"
            >
              {ws.name}
            </button>
          </h3>

          <p className="mt-1.5 text-sm text-slate-500 leading-relaxed line-clamp-2 min-h-[2.5rem]">
            {ws.description || 'Shared directory where all members can view, edit, and import documents.'}
          </p>
        </div>

        <div className="mt-4 pt-3.5 border-t border-slate-100 flex items-center justify-between gap-3 text-xs text-slate-500 tabular-nums">
          <span className="truncate">
            {docCount} {docCount === 1 ? 'file' : 'files'} · {memberUsers.length}{' '}
            {memberUsers.length === 1 ? 'member' : 'members'} · {formatRelativeTimestamp(ws.updatedAt)}
          </span>
          <span className="inline-flex items-center gap-1 font-medium text-indigo-600 group-hover:translate-x-0.5 transition-transform shrink-0">
            Open
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </span>
        </div>
      </article>
    );
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5 min-w-0 shrink-0">
            <div
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white shadow-xs shrink-0"
              aria-hidden="true"
            >
              <FileText className="w-4 h-4" />
            </div>
            <span className="text-[17px] font-semibold tracking-tight text-slate-900 whitespace-nowrap">
              Ajaia Docs
            </span>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={onOpenImport}
              className="hidden md:inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 whitespace-nowrap shrink-0"
            >
              <Upload className="w-4 h-4 text-slate-500" aria-hidden="true" />
              Import File (.md, .txt)
            </button>
            <button
              type="button"
              onClick={onCreateDocument}
              className="hidden md:inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white shadow-xs hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              New Document
            </button>
            <div className="hidden md:block h-6 w-px bg-slate-200" aria-hidden="true" />
            <UserSwitcher
              users={users}
              activeUser={activeUser}
              onSelectUser={onSelectUser}
            />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        {/* Workspace Heading & Mobile Primary Actions */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-slate-200/80">
          <div>
            <h1 className="text-2xl sm:text-[28px] font-semibold tracking-tight text-slate-900">
              Welcome back, {activeUser.name.split(' ')[0]}
            </h1>
            <p className="mt-1 text-sm text-slate-500 tabular-nums">
              {totalOwned} owned {totalOwned === 1 ? 'document' : 'documents'} · {totalShared}{' '}
              shared or public · {workspaces.length}{' '}
              {workspaces.length === 1 ? 'workspace' : 'workspaces'}
            </p>
          </div>

          {/* Mobile / Tablet primary action buttons */}
          <div className="flex flex-wrap items-center gap-2.5 md:hidden">
            <button
              type="button"
              onClick={onCreateDocument}
              className="inline-flex flex-1 sm:flex-none items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              New Document
            </button>
            <button
              type="button"
              onClick={onOpenImport}
              className="inline-flex flex-1 sm:flex-none items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Upload className="w-4 h-4 text-slate-500" aria-hidden="true" />
              Import (.md, .txt)
            </button>
          </div>
        </div>

        {/* Filter Tabs & Search */}
        <div className="mt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div
            role="tablist"
            aria-label="Document sections"
            className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-slate-200 bg-slate-100/80 p-1 self-start"
          >
            {(
              [
                { id: 'all', label: 'All', count: totalOwned + totalShared },
                { id: 'owned', label: 'My Documents', count: totalOwned },
                { id: 'shared', label: 'Shared With Me', count: totalShared },
                { id: 'workspaces', label: 'Workspaces', count: workspaces.length },
              ] as const
            ).map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 ${
                    selected
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`tabular-nums text-[11px] ${
                      selected ? 'text-slate-500' : 'text-slate-400'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-72">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400"
              aria-hidden="true"
            />
            <label htmlFor="dashboard-search" className="sr-only">
              Search documents and workspaces
            </label>
            <input
              id="dashboard-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search documents or workspaces..."
              className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
        </div>

        {/* Sections */}
        <div className="mt-8 space-y-10">
          {isLoading ? (
            renderSkeletonGrid()
          ) : (
            <>
              {(activeTab === 'all' || activeTab === 'workspaces') && (
                <section aria-labelledby="workspaces-heading">
                  <div className="mb-4 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <h2
                        id="workspaces-heading"
                        className="text-sm font-semibold text-slate-900 tracking-tight"
                      >
                        Workspaces
                      </h2>
                      <span className="text-xs text-slate-500 tabular-nums">
                        {filteredWorkspaces.length}{' '}
                        {filteredWorkspaces.length === 1 ? 'directory' : 'directories'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={onCreateWorkspace}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition-colors whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                      New Workspace
                    </button>
                  </div>

                  {filteredWorkspaces.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {filteredWorkspaces.map((ws) => renderWorkspaceCard(ws))}
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white/70 px-6 py-10 text-center">
                      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-400">
                        <FolderKanban className="w-5 h-5" />
                      </div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        {searchQuery.trim()
                          ? 'No matching workspaces'
                          : 'No workspaces yet'}
                      </h3>
                      <p className="mt-1 text-sm text-slate-500 max-w-sm">
                        {searchQuery.trim()
                          ? `No workspaces match "${searchQuery.trim()}".`
                          : 'Create a shared workspace directory and invite teammates so everyone can view, edit, and import files together.'}
                      </p>
                      {!searchQuery.trim() && (
                        <button
                          type="button"
                          onClick={onCreateWorkspace}
                          className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
                        >
                          <Plus className="w-4 h-4" aria-hidden="true" />
                          New Workspace
                        </button>
                      )}
                    </div>
                  )}
                </section>
              )}

              {(activeTab === 'all' || activeTab === 'owned') && (
                <section aria-labelledby="my-documents-heading">
                  <div className="mb-4 flex items-center justify-between gap-2">
                    <h2
                      id="my-documents-heading"
                      className="text-sm font-semibold text-slate-900 tracking-tight"
                    >
                      My Documents
                    </h2>
                    <span className="text-xs text-slate-500 tabular-nums">
                      {myDocs.length} {myDocs.length === 1 ? 'item' : 'items'}
                    </span>
                  </div>

                  {myDocs.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {myDocs.map((doc) => (
                        <DocumentCard
                          key={doc.id}
                          doc={doc}
                          activeUser={activeUser}
                          workspace={doc.workspaceId ? workspaceMap.get(doc.workspaceId) : undefined}
                          showWorkspaceBadge
                          isMenuOpen={openMenuDocId === doc.id}
                          onToggleMenu={(id) =>
                            setOpenMenuDocId((prev) => (prev === id ? null : id))
                          }
                          onCloseMenu={() => setOpenMenuDocId(null)}
                          onOpenDocument={onOpenDocument}
                          onRenameDocument={onRenameDocument}
                          onShareDocument={onShareDocument}
                          onUpdateVisibility={onUpdateVisibility}
                          onDeleteDocument={onDeleteDocument}
                          onOpenWorkspace={onOpenWorkspace}
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white/70 px-6 py-8 sm:py-12 text-center">
                      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-400">
                        <FolderOpen className="w-5 h-5" />
                      </div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        {searchQuery.trim()
                          ? 'No matching documents'
                          : 'No documents yet'}
                      </h3>
                      <p className="mt-1 text-sm text-slate-500 max-w-sm">
                        {searchQuery.trim()
                          ? `No documents owned by ${activeUser.name} match "${searchQuery.trim()}".`
                          : 'Create a fresh document or import a Markdown or plain text file to get started.'}
                      </p>
                      {!searchQuery.trim() && (
                        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                          <button
                            type="button"
                            onClick={onCreateDocument}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
                          >
                            <Plus className="w-4 h-4" aria-hidden="true" />
                            New Document
                          </button>
                          <button
                            type="button"
                            onClick={onOpenImport}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
                          >
                            <Upload className="w-4 h-4 text-slate-500" aria-hidden="true" />
                            Import File (.md, .txt)
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </section>
              )}

              {(activeTab === 'all' || activeTab === 'shared') && (
                <section aria-labelledby="shared-documents-heading">
                  <div className="mb-4 flex items-center justify-between gap-2">
                    <h2
                      id="shared-documents-heading"
                      className="text-sm font-semibold text-slate-900 tracking-tight"
                    >
                      Shared With Me
                    </h2>
                    <span className="text-xs text-slate-500 tabular-nums">
                      {sharedDocs.length} {sharedDocs.length === 1 ? 'item' : 'items'}
                    </span>
                  </div>

                  {sharedDocs.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {sharedDocs.map((doc) => (
                        <DocumentCard
                          key={doc.id}
                          doc={doc}
                          activeUser={activeUser}
                          workspace={doc.workspaceId ? workspaceMap.get(doc.workspaceId) : undefined}
                          showWorkspaceBadge
                          isMenuOpen={openMenuDocId === doc.id}
                          onToggleMenu={(id) =>
                            setOpenMenuDocId((prev) => (prev === id ? null : id))
                          }
                          onCloseMenu={() => setOpenMenuDocId(null)}
                          onOpenDocument={onOpenDocument}
                          onRenameDocument={onRenameDocument}
                          onShareDocument={onShareDocument}
                          onUpdateVisibility={onUpdateVisibility}
                          onDeleteDocument={onDeleteDocument}
                          onOpenWorkspace={onOpenWorkspace}
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-white/50 px-6 py-10 text-center">
                      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-400">
                        <Users className="w-5 h-5" />
                      </div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        {searchQuery.trim()
                          ? 'No shared matches'
                          : 'Nothing shared with you yet'}
                      </h3>
                      <p className="mt-1 text-sm text-slate-500 max-w-sm">
                        {searchQuery.trim()
                          ? `No shared or public documents match "${searchQuery.trim()}".`
                          : 'Documents shared with you, workspace files, or public documents will appear here.'}
                      </p>
                    </div>
                  )}
                </section>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
