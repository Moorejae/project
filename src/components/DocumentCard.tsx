import { useEffect, useRef } from 'react';
import {
  Check,
  Eye,
  FolderKanban,
  Globe,
  Lock,
  MoreVertical,
  Paperclip,
  Pencil,
  Share2,
  Trash2,
  Users,
} from 'lucide-react';
import { Document, DocumentVisibility, User, Workspace } from '../types/document';
import { getDisplayUser, getUserDocumentPermission } from '../services/documentService';
import {
  extractPreviewSnippet,
  formatFullTimestamp,
  formatRelativeTimestamp,
} from '../utils/markdown';
import { AvatarBadge } from './AvatarBadge';

interface DocumentCardProps {
  doc: Document;
  activeUser: User;
  workspace?: Workspace;
  showWorkspaceBadge?: boolean;
  isMenuOpen: boolean;
  onToggleMenu: (docId: string) => void;
  onCloseMenu: () => void;
  onOpenDocument: (doc: Document) => void;
  onRenameDocument: (doc: Document) => void;
  onShareDocument: (doc: Document) => void;
  onUpdateVisibility: (doc: Document, visibility: DocumentVisibility) => void;
  onDeleteDocument: (doc: Document) => void;
  onOpenWorkspace?: (workspace: Workspace) => void;
}

export function DocumentCard({
  doc,
  activeUser,
  workspace,
  showWorkspaceBadge = false,
  isMenuOpen,
  onToggleMenu,
  onCloseMenu,
  onOpenDocument,
  onRenameDocument,
  onShareDocument,
  onUpdateVisibility,
  onDeleteDocument,
  onOpenWorkspace,
}: DocumentCardProps) {
  const menuContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isMenuOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        onCloseMenu();
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseMenu();
      }
    };

    window.document.addEventListener('mousedown', handleClickOutside);
    window.document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.document.removeEventListener('mousedown', handleClickOutside);
      window.document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMenuOpen, onCloseMenu]);

  const ownerUser = getDisplayUser(doc.ownerEmail);
  const permission = getUserDocumentPermission(doc, activeUser.email, workspace);
  const isOwner = permission === 'owner';
  const visibility: DocumentVisibility = doc.visibility === 'public' ? 'public' : 'private';
  const isPublic = visibility === 'public';
  const snippet = extractPreviewSnippet(doc.contentHtml, 140, doc.title);
  const activeShareCount = doc.shares.filter(
    (s) => (s.status ?? 'accepted') === 'accepted'
  ).length;
  const pendingShareCount = doc.shares.filter((s) => s.status === 'pending').length;
  const shareCount = activeShareCount;
  const relativeTime = formatRelativeTimestamp(doc.updatedAt);
  const fullTime = formatFullTimestamp(doc.updatedAt);

  return (
    <article
      className={`group relative flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 transition-all duration-150 hover:border-slate-300 hover:shadow-md hover:shadow-slate-900/5 ${
        isMenuOpen ? 'z-20' : ''
      }`}
    >
      <div>
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            {isOwner ? (
              <span className="inline-flex items-center rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700 whitespace-nowrap shrink-0">
                Owner
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 whitespace-nowrap truncate max-w-[190px]">
                <AvatarBadge user={ownerUser} size="xs" />
                <span className="truncate">Owned by {ownerUser.name}</span>
              </span>
            )}

            {showWorkspaceBadge && workspace && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenWorkspace?.(workspace);
                }}
                title={`Open workspace "${workspace.name}"`}
                className="relative z-10 inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] font-medium text-slate-600 hover:border-slate-300 hover:text-slate-900 transition-colors max-w-[172px]"
              >
                <FolderKanban className="w-3 h-3 text-slate-400 shrink-0" aria-hidden="true" />
                <span className="truncate">{workspace.name}</span>
              </button>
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
                  onToggleMenu(doc.id);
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
                  className="animate-fade-in absolute right-0 top-full mt-1.5 w-52 rounded-lg border border-slate-200 bg-white p-1 shadow-lg shadow-slate-900/10 z-30"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onCloseMenu();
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
                      onCloseMenu();
                      onShareDocument(doc);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors"
                  >
                    <Share2 className="w-4 h-4 text-slate-500" aria-hidden="true" />
                    <span>Share</span>
                  </button>

                  <div className="my-1 h-px bg-slate-100" aria-hidden="true" />
                  <div className="px-2.5 pt-1 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Visibility
                  </div>
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={!isPublic}
                    onClick={() => {
                      onCloseMenu();
                      if (isPublic) onUpdateVisibility(doc, 'private');
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors ${
                      !isPublic
                        ? 'bg-slate-50 text-slate-900 font-medium'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Lock className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                      <span>Private</span>
                    </span>
                    {!isPublic && (
                      <Check className="w-3.5 h-3.5 text-indigo-600 shrink-0" aria-hidden="true" />
                    )}
                  </button>
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={isPublic}
                    onClick={() => {
                      onCloseMenu();
                      if (!isPublic) onUpdateVisibility(doc, 'public');
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors ${
                      isPublic
                        ? 'bg-emerald-50/70 text-emerald-800 font-medium'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Globe className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                      <span>Public</span>
                    </span>
                    {isPublic && (
                      <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                    )}
                  </button>

                  <div className="my-1 h-px bg-slate-100" aria-hidden="true" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onCloseMenu();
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
          {(doc.attachments?.length ?? 0) > 0 && (
            <span
              title={`${doc.attachments!.length} ${
                doc.attachments!.length === 1 ? 'attachment' : 'attachments'
              }`}
              className="inline-flex items-center gap-1 text-slate-400 shrink-0"
            >
              <Paperclip className="w-3 h-3" aria-hidden="true" />
              <span>{doc.attachments!.length}</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isOwner ? (
            isPublic ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 whitespace-nowrap">
                <Globe className="w-3 h-3" aria-hidden="true" />
                Public
              </span>
            ) : shareCount > 0 ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 whitespace-nowrap">
                <Users className="w-3 h-3" aria-hidden="true" />
                {pendingShareCount > 0
                  ? `Shared · ${shareCount} (+${pendingShareCount} pending)`
                  : `Shared · ${shareCount}`}
              </span>
            ) : pendingShareCount > 0 ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 whitespace-nowrap">
                <Users className="w-3 h-3" aria-hidden="true" />
                {`Pending · ${pendingShareCount}`}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 whitespace-nowrap">
                <Lock className="w-3 h-3" aria-hidden="true" />
                Private
              </span>
            )
          ) : permission === 'view' ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-700 whitespace-nowrap">
              {isPublic ? (
                <Globe className="w-3 h-3 text-emerald-600" aria-hidden="true" />
              ) : (
                <Eye className="w-3 h-3" aria-hidden="true" />
              )}
              {isPublic ? 'Public · View' : 'View only'}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 whitespace-nowrap">
              <Pencil className="w-3 h-3" aria-hidden="true" />
              Can edit
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
