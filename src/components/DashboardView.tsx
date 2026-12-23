import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FileText,
  FolderOpen,
  MoreVertical,
  Pencil,
  Plus,
  Search,
  Share2,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { Document, User } from '../types/document';
import { getDisplayUser } from '../services/documentService';
import {
  extractPreviewSnippet,
  formatFullTimestamp,
  formatRelativeTimestamp,
} from '../utils/markdown';
import { AvatarBadge } from './AvatarBadge';
import { UserSwitcher } from './UserSwitcher';

interface DashboardViewProps {
  activeUser: User;
  users: User[];
  documents: Document[];
  isLoading: boolean;
  onSelectUser: (user: User) => void;
  onCreateDocument: () => void;
  onOpenImport: () => void;
  onOpenDocument: (doc: Document) => void;
  onRenameDocument: (doc: Document) => void;
  onShareDocument: (doc: Document) => void;
  onDeleteDocument: (doc: Document) => void;
}

type DashboardTab = 'all' | 'owned' | 'shared';

export function DashboardView({
  activeUser,
  users,
  documents,
  isLoading,
  onSelectUser,
  onCreateDocument,
  onOpenImport,
  onOpenDocument,
  onRenameDocument,
  onShareDocument,
  onDeleteDocument,
}: DashboardViewProps) {
  const [activeTab, setActiveTab] = useState<DashboardTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [openMenuDocId, setOpenMenuDocId] = useState<string | null>(null);
  const menuContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openMenuDocId) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setOpenMenuDocId(null);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenMenuDocId(null);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openMenuDocId]);

  const { myDocs, sharedDocs } = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const matchesQuery = (doc: Document) => {
      if (!query) return true;
      const snippet = extractPreviewSnippet(doc.contentHtml, 400).toLowerCase();
      return (
        doc.title.toLowerCase().includes(query) ||
        snippet.includes(query) ||
        doc.ownerEmail.toLowerCase().includes(query)
      );
    };

    const owned: Document[] = [];
    const shared: Document[] = [];

    for (const doc of documents) {
      if (!matchesQuery(doc)) continue;
      if (doc.ownerEmail.toLowerCase() === activeUser.email.toLowerCase()) {
        owned.push(doc);
      } else if (
        doc.shares.some((s) => s.email.toLowerCase() === activeUser.email.toLowerCase())
      ) {
        shared.push(doc);
      }
    }

    return { myDocs: owned, sharedDocs: shared };
  }, [documents, activeUser.email, searchQuery]);

  const totalOwned = useMemo(
    () =>
      documents.filter(
        (d) => d.ownerEmail.toLowerCase() === activeUser.email.toLowerCase()
      ).length,
    [documents, activeUser.email]
  );

  const totalShared = useMemo(
    () =>
      documents.filter(
        (d) =>
          d.ownerEmail.toLowerCase() !== activeUser.email.toLowerCase() &&
          d.shares.some((s) => s.email.toLowerCase() === activeUser.email.toLowerCase())
      ).length,
    [documents, activeUser.email]
  );

  const renderDocumentCard = (doc: Document, isOwner: boolean) => {
    const ownerUser = getDisplayUser(doc.ownerEmail);
    const snippet = extractPreviewSnippet(doc.contentHtml, 140, doc.title);
    const shareCount = doc.shares.length;
    const relativeTime = formatRelativeTimestamp(doc.updatedAt);
    const fullTime = formatFullTimestamp(doc.updatedAt);

    const isMenuOpen = openMenuDocId === doc.id;

    return (
      <article
        key={doc.id}
        className={`group relative flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 transition-all duration-150 hover:border-slate-300 hover:shadow-md hover:shadow-slate-900/5 ${
          isMenuOpen ? 'z-20' : ''
        }`}
      >
        <div>
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              {isOwner ? (
                <span className="inline-flex items-center rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700 whitespace-nowrap shrink-0">
                  Owner
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 whitespace-nowrap truncate max-w-[210px]">
                  <AvatarBadge user={ownerUser} size="xs" />
                  <span className="truncate">Owned by {ownerUser.name}</span>
                </span>
              )}
            </div>

            {isOwner && (
              <div
                ref={isMenuOpen ? menuContainerRef : undefined}
                className="relative z-20 shrink-0"
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpenMenuDocId((prev) => (prev === doc.id ? null : doc.id));
                  }}
                  aria-haspopup="menu"
                  aria-expanded={isMenuOpen}
                  aria-label={`More actions for "${doc.title}"`}
                  title="More actions"
                  className={`rounded-md p-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 ${
                    isMenuOpen
                      ? 'bg-slate-100 text-slate-900'
                      : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
                  }`}
                >
                  <MoreVertical className="w-4 h-4" />
                </button>

                {isMenuOpen && (
                  <div
                    role="menu"
                    aria-label={`Actions for "${doc.title}"`}
                    onClick={(e) => e.stopPropagation()}
                    className="animate-fade-in absolute right-0 top-full mt-1.5 w-44 rounded-lg border border-slate-200 bg-white p-1 shadow-lg shadow-slate-900/10 z-30"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setOpenMenuDocId(null);
                        onRenameDocument(doc);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors"
                    >
                      <Pencil className="w-4 h-4 text-slate-500" aria-hidden="true" />
                      <span>Edit name</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setOpenMenuDocId(null);
                        onShareDocument(doc);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors"
                    >
                      <Share2 className="w-4 h-4 text-slate-500" aria-hidden="true" />
                      <span>Share</span>
                    </button>
                    <div className="my-1 h-px bg-slate-100" aria-hidden="true" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setOpenMenuDocId(null);
                        onDeleteDocument(doc);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm text-red-600 hover:bg-red-50 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                      <span>Delete</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          <h3 className="mt-3 text-[15px] font-semibold text-slate-900 leading-snug tracking-tight">
            <button
              type="button"
              onClick={() => onOpenDocument(doc)}
              className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 rounded-sm after:absolute after:inset-0 after:rounded-xl after:content-[''] group-hover:text-indigo-700 transition-colors line-clamp-1"
            >
              {doc.title}
            </button>
          </h3>

          <p className="mt-2 text-sm text-slate-500 leading-relaxed line-clamp-2 min-h-[2.6rem]">
            {snippet}
          </p>
        </div>

        <div className="mt-5 pt-3.5 border-t border-slate-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-500 tabular-nums min-w-0">
            <span title={fullTime} className="truncate">
              Updated {relativeTime}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {shareCount > 0 ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 whitespace-nowrap">
                <Users className="w-3 h-3" aria-hidden="true" />
                {isOwner ? `Shared · ${shareCount}` : 'Shared'}
              </span>
            ) : (
              <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 whitespace-nowrap">
                Private
              </span>
            )}
          </div>
        </div>
      </article>
    );
  };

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
              {totalOwned} owned {totalOwned === 1 ? 'document' : 'documents'} · {totalShared} shared with you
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
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100/80 p-1 self-start"
          >
            {(
              [
                { id: 'all', label: 'All', count: totalOwned + totalShared },
                { id: 'owned', label: 'My Documents', count: totalOwned },
                { id: 'shared', label: 'Shared With Me', count: totalShared },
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
              Search documents
            </label>
            <input
              id="dashboard-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search documents..."
              className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
        </div>

        {/* Document Sections */}
        <div className="mt-8 space-y-10">
          {isLoading ? (
            renderSkeletonGrid()
          ) : (
            <>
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
                      {myDocs.map((doc) => renderDocumentCard(doc, true))}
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
                      {sharedDocs.map((doc) => renderDocumentCard(doc, false))}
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
                          ? `No shared documents match "${searchQuery.trim()}".`
                          : 'When teammates share a document with your workspace account, it will appear here.'}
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
