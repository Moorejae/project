import { FormEvent, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Eye,
  FolderKanban,
  FolderOpen,
  Pencil,
  Plus,
  Search,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { Document, DocumentVisibility, User, Workspace } from '../types/document';
import {
  canContributeToWorkspace,
  canManageWorkspace,
  getDisplayUser,
  getUserWorkspaceRole,
} from '../services/documentService';
import { extractPreviewSnippet } from '../utils/markdown';
import { AvatarBadge } from './AvatarBadge';
import { DocumentCard } from './DocumentCard';
import { UserSwitcher } from './UserSwitcher';

interface WorkspaceViewProps {
  workspace: Workspace;
  documents: Document[];
  activeUser: User;
  users: User[];
  onSelectUser: (user: User) => void;
  onBack: () => void;
  onUpdateWorkspaceName: (name: string) => Promise<void>;
  onOpenMembers: () => void;
  onCreateDocument: () => void;
  onOpenImport: () => void;
  onOpenDocument: (doc: Document) => void;
  onRenameDocument: (doc: Document) => void;
  onShareDocument: (doc: Document) => void;
  onUpdateVisibility: (doc: Document, visibility: DocumentVisibility) => void;
  onDeleteDocument: (doc: Document) => void;
}

export function WorkspaceView({
  workspace,
  documents,
  activeUser,
  users,
  onSelectUser,
  onBack,
  onUpdateWorkspaceName,
  onOpenMembers,
  onCreateDocument,
  onOpenImport,
  onOpenDocument,
  onRenameDocument,
  onShareDocument,
  onUpdateVisibility,
  onDeleteDocument,
}: WorkspaceViewProps) {
  const [isEditingName, setIsEditingName] = useState(false);
  const [draftName, setDraftName] = useState(workspace.name);
  const [nameError, setNameError] = useState<string | null>(null);
  const [isSavingName, setIsSavingName] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [openMenuDocId, setOpenMenuDocId] = useState<string | null>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraftName(workspace.name);
    setNameError(null);
    setIsEditingName(false);
  }, [workspace.id, workspace.name]);

  useEffect(() => {
    if (isEditingName) {
      window.setTimeout(() => {
        nameInputRef.current?.focus();
        nameInputRef.current?.select();
      }, 15);
    }
  }, [isEditingName]);

  const ownerUser = getDisplayUser(workspace.ownerEmail);
  const memberUsers = [
    ownerUser,
    ...workspace.memberEmails.map((email) => getDisplayUser(email)),
  ];
  const activeRole = getUserWorkspaceRole(workspace, activeUser.email);
  const canManage = canManageWorkspace(workspace, activeUser.email);
  const canContribute = canContributeToWorkspace(workspace, activeUser.email);
  const roleLabel =
    activeRole === 'owner'
      ? 'Owner'
      : activeRole === 'admin'
        ? 'Admin'
        : activeRole === 'viewer'
          ? 'Viewer'
          : 'Editor';
  const roleBadgeClass =
    activeRole === 'owner' || activeRole === 'admin'
      ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
      : activeRole === 'viewer'
        ? 'border-slate-200 bg-slate-100 text-slate-600'
        : 'border-emerald-200 bg-emerald-50 text-emerald-700';

  const filteredDocs = documents.filter((doc) => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return true;
    const snippet = extractPreviewSnippet(doc.contentHtml, 400).toLowerCase();
    return (
      doc.title.toLowerCase().includes(query) ||
      snippet.includes(query) ||
      doc.ownerEmail.toLowerCase().includes(query)
    );
  });

  const handleSaveName = async (e?: FormEvent) => {
    e?.preventDefault();
    const trimmed = draftName.trim();
    if (!trimmed) {
      setNameError('Workspace name cannot be empty.');
      return;
    }
    if (trimmed.length > 80) {
      setNameError('Workspace name must be 80 characters or fewer.');
      return;
    }
    if (trimmed === workspace.name) {
      setNameError(null);
      setIsEditingName(false);
      return;
    }
    setIsSavingName(true);
    setNameError(null);
    try {
      await onUpdateWorkspaceName(trimmed);
      setIsEditingName(false);
    } catch (err) {
      setNameError(err instanceof Error ? err.message : 'Unable to rename workspace.');
    } finally {
      setIsSavingName(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4 text-slate-500" aria-hidden="true" />
              <span className="hidden sm:inline">Dashboard</span>
            </button>
            <div className="hidden sm:flex items-center gap-2 min-w-0 text-sm text-slate-500">
              <FolderKanban className="w-4 h-4 text-indigo-600 shrink-0" aria-hidden="true" />
              <span className="truncate font-medium text-slate-900">{workspace.name}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            {canContribute ? (
              <>
                <button
                  type="button"
                  onClick={onOpenImport}
                  className="hidden md:inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition-colors whitespace-nowrap shrink-0"
                >
                  <Upload className="w-4 h-4 text-slate-500" aria-hidden="true" />
                  Import File (.md, .txt)
                </button>
                <button
                  type="button"
                  onClick={onCreateDocument}
                  className="hidden md:inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  New Document
                </button>
              </>
            ) : (
              <span className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-600 whitespace-nowrap shrink-0">
                <Eye className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                View only
              </span>
            )}
            <div className="hidden md:block h-6 w-px bg-slate-200" aria-hidden="true" />
            <UserSwitcher users={users} activeUser={activeUser} onSelectUser={onSelectUser} />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        {/* Workspace Hero Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 pb-6 border-b border-slate-200/80">
          <div className="min-w-0 flex-1">
            {isEditingName ? (
              <form
                onSubmit={(e) => void handleSaveName(e)}
                className="flex flex-col gap-1.5 max-w-lg"
                noValidate
              >
                <div className="flex items-center gap-2">
                  <label htmlFor="workspace-rename-input" className="sr-only">
                    Workspace name
                  </label>
                  <input
                    ref={nameInputRef}
                    id="workspace-rename-input"
                    type="text"
                    value={draftName}
                    onChange={(e) => {
                      setDraftName(e.target.value);
                      if (nameError) setNameError(null);
                    }}
                    disabled={isSavingName}
                    className={`flex-1 min-w-0 rounded-lg border px-3 py-1.5 text-xl font-semibold tracking-tight text-slate-900 focus:outline-none focus:ring-2 ${
                      nameError
                        ? 'border-red-300 bg-red-50/40 focus:border-red-500 focus:ring-red-500/20'
                        : 'border-indigo-300 bg-white focus:border-indigo-500 focus:ring-indigo-500/20'
                    }`}
                  />
                  <button
                    type="submit"
                    disabled={isSavingName}
                    aria-label="Save workspace name"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-colors disabled:opacity-60 shrink-0"
                  >
                    <Check className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftName(workspace.name);
                      setNameError(null);
                      setIsEditingName(false);
                    }}
                    disabled={isSavingName}
                    aria-label="Cancel renaming workspace"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 transition-colors shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                {nameError && (
                  <p role="alert" className="flex items-center gap-1.5 text-xs text-red-600">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{nameError}</span>
                  </p>
                )}
              </form>
            ) : (
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-2xl sm:text-[28px] font-semibold tracking-tight text-slate-900">
                  {workspace.name}
                </h1>
                <span
                  className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${roleBadgeClass}`}
                >
                  {roleLabel}
                </span>
                {canManage && (
                  <button
                    type="button"
                    onClick={() => setIsEditingName(true)}
                    aria-label="Rename workspace"
                    title="Rename workspace"
                    className="inline-flex items-center gap-1 rounded-md border border-transparent px-2 py-1 text-xs font-medium text-slate-500 hover:border-slate-200 hover:bg-white hover:text-slate-900 transition-colors"
                  >
                    <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Rename</span>
                  </button>
                )}
              </div>
            )}

            {workspace.description && (
              <p className="mt-1.5 text-sm text-slate-500 max-w-2xl">{workspace.description}</p>
            )}

            <p className="mt-2 text-xs text-slate-500 tabular-nums">
              {documents.length} {documents.length === 1 ? 'document' : 'documents'} ·{' '}
              {memberUsers.length} {memberUsers.length === 1 ? 'member' : 'members'} ·{' '}
              {canContribute ? 'You can edit & add documents' : 'Read-only viewer access'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="flex items-center -space-x-0.5" aria-label="Workspace members">
              {memberUsers.slice(0, 5).map((member) => (
                <div
                  key={member.email}
                  title={member.name}
                  className="rounded-full ring-2 ring-[#F8FAFC]"
                >
                  <AvatarBadge user={member} size="sm" />
                </div>
              ))}
              {memberUsers.length > 5 && (
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-slate-200 text-[11px] font-semibold text-slate-700 ring-2 ring-[#F8FAFC]">
                  +{memberUsers.length - 5}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={onOpenMembers}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition-colors whitespace-nowrap shrink-0"
            >
              <UserPlus className="w-4 h-4 text-slate-500" aria-hidden="true" />
              <span>Members ({memberUsers.length})</span>
            </button>
          </div>
        </div>

        {/* Mobile Actions */}
        {canContribute ? (
          <div className="mt-5 flex flex-wrap items-center gap-2.5 md:hidden">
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
        ) : (
          <div className="mt-4 md:hidden">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-600">
              <Eye className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
              View-only access in this workspace
            </span>
          </div>
        )}

        {/* Search & Count */}
        <div className="mt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <h2 className="text-sm font-semibold text-slate-900 tracking-tight">
            Workspace Documents{' '}
            <span className="ml-1.5 font-normal text-slate-500 tabular-nums">
              ({filteredDocs.length})
            </span>
          </h2>

          <div className="relative w-full sm:w-72">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400"
              aria-hidden="true"
            />
            <label htmlFor="workspace-search" className="sr-only">
              Search workspace documents
            </label>
            <input
              id="workspace-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search workspace files..."
              className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
        </div>

        {/* Document Grid */}
        <div className="mt-6">
          {filteredDocs.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredDocs.map((doc) => (
                <DocumentCard
                  key={doc.id}
                  doc={doc}
                  activeUser={activeUser}
                  workspace={workspace}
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
                />
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white/70 px-6 py-12 text-center">
              <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-400">
                <FolderOpen className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-semibold text-slate-900">
                {searchQuery.trim()
                  ? 'No matching workspace documents'
                  : 'No files in this workspace yet'}
              </h3>
              <p className="mt-1 text-sm text-slate-500 max-w-sm">
                {searchQuery.trim()
                  ? `No documents in "${workspace.name}" match "${searchQuery.trim()}".`
                  : 'Create a new document or import a .md or .txt file directly into this workspace so every member can contribute.'}
              </p>
              {!searchQuery.trim() && canContribute && (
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
        </div>
      </main>
    </div>
  );
}
