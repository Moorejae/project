import { FormEvent, useEffect, useState } from 'react';
import {
  AlertCircle,
  BookmarkPlus,
  Clock,
  History,
  RotateCcw,
  X,
} from 'lucide-react';
import { DocumentFont, DocumentVersion } from '../types/document';
import { getDisplayUser } from '../services/documentService';
import { countWords, formatFullTimestamp, formatRelativeTimestamp } from '../utils/markdown';
import { AvatarBadge } from './AvatarBadge';

interface VersionHistoryModalProps {
  isOpen: boolean;
  documentTitle: string;
  currentFontFamily: DocumentFont;
  versions: DocumentVersion[];
  canEdit: boolean;
  onClose: () => void;
  onSaveSnapshot: (note?: string) => Promise<void>;
  onRestoreVersion: (versionId: string) => Promise<void>;
}

export function VersionHistoryModal({
  isOpen,
  documentTitle,
  currentFontFamily,
  versions,
  canEdit,
  onClose,
  onSaveSnapshot,
  onRestoreVersion,
}: VersionHistoryModalProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [noteInput, setNoteInput] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setNoteInput('');
      setError(null);
      setIsSaving(false);
      setIsRestoring(false);
      return;
    }
    setSelectedId((prev) => {
      if (prev && versions.some((v) => v.id === prev)) return prev;
      return versions[0]?.id ?? null;
    });
  }, [isOpen, versions]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving && !isRestoring) {
        onClose();
      }
    };
    window.document.addEventListener('keydown', handleKey);
    return () => window.document.removeEventListener('keydown', handleKey);
  }, [isOpen, isSaving, isRestoring, onClose]);

  if (!isOpen) return null;

  const selectedVersion = versions.find((v) => v.id === selectedId) ?? versions[0] ?? null;

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!canEdit || isSaving) return;
    setIsSaving(true);
    setError(null);
    try {
      await onSaveSnapshot(noteInput.trim() || undefined);
      setNoteInput('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save version snapshot.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleRestore = async () => {
    if (!canEdit || !selectedVersion || isRestoring) return;
    setIsRestoring(true);
    setError(null);
    try {
      await onRestoreVersion(selectedVersion.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to restore version.');
    } finally {
      setIsRestoring(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/35 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSaving && !isRestoring) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="version-history-title"
        className="flex h-full w-full max-w-4xl flex-col bg-white shadow-2xl shadow-slate-900/15 border-l border-slate-200 animate-modal-in"
      >
        {/* Drawer Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 sm:px-6 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700">
              <History className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="version-history-title"
                className="text-base font-semibold text-slate-900 tracking-tight"
              >
                Version history
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 truncate tabular-nums">
                {documentTitle} · {versions.length}{' '}
                {versions.length === 1 ? 'snapshot' : 'snapshots'} saved
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving || isRestoring}
            aria-label="Close version history"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Manual Checkpoint Form (Editors / Owners only) */}
        {canEdit ? (
          <form
            onSubmit={(e) => void handleSave(e)}
            className="border-b border-slate-100 bg-slate-50/70 px-5 sm:px-6 py-3"
          >
            <div className="flex flex-col sm:flex-row gap-2">
              <label htmlFor="version-note-input" className="sr-only">
                Snapshot label
              </label>
              <input
                id="version-note-input"
                type="text"
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                maxLength={80}
                placeholder="Optional label (e.g. Before review, v1 final)"
                className="flex-1 min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs sm:text-sm font-medium text-white hover:bg-slate-800 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <BookmarkPlus className="w-4 h-4" aria-hidden="true" />
                {isSaving ? 'Saving...' : 'Save snapshot'}
              </button>
            </div>
            {error && (
              <p role="alert" className="mt-2 flex items-center gap-1.5 text-xs text-red-600">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </p>
            )}
          </form>
        ) : (
          <div className="border-b border-slate-100 bg-slate-50/70 px-5 sm:px-6 py-2.5 text-xs text-slate-600">
            View-only access — you can browse saved snapshots, but cannot create or restore versions.
          </div>
        )}

        {/* Main Content: Snapshot List + Preview Pane */}
        {versions.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-400">
              <Clock className="w-5 h-5" aria-hidden="true" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900">No snapshots yet</h3>
            <p className="mt-1 text-sm text-slate-500 max-w-sm">
              {canEdit
                ? 'Versions are captured automatically as you edit, or save a named snapshot above anytime.'
                : 'Snapshots will appear here once an editor updates this document or saves a checkpoint.'}
            </p>
          </div>
        ) : (
          <div className="flex flex-1 flex-col md:flex-row min-h-0 overflow-hidden">
            {/* Left Column: Snapshot Timeline */}
            <aside
              aria-label="Saved versions"
              className="w-full md:w-72 shrink-0 border-b md:border-b-0 md:border-r border-slate-200 overflow-y-auto max-h-56 md:max-h-none bg-white"
            >
              <ul className="divide-y divide-slate-100">
                {versions.map((version, index) => {
                  const author = getDisplayUser(version.savedBy);
                  const isSelected = selectedVersion?.id === version.id;
                  const words = countWords(version.contentHtml);
                  return (
                    <li key={version.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedId(version.id)}
                        aria-current={isSelected ? 'true' : undefined}
                        className={`w-full text-left px-4 py-3 transition-colors border-l-2 ${
                          isSelected
                            ? 'border-l-indigo-600 bg-indigo-50/50'
                            : 'border-l-transparent hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <AvatarBadge user={author} size="xs" />
                            <span className="text-xs font-semibold text-slate-900 truncate">
                              {author.name}
                            </span>
                          </div>
                          {index === 0 && (
                            <span className="text-[10px] font-medium text-indigo-700 bg-indigo-50 border border-indigo-100 rounded px-1.5 py-0.5 whitespace-nowrap shrink-0">
                              Latest
                            </span>
                          )}
                        </div>

                        <p className="mt-1.5 text-xs font-medium text-slate-800 truncate">
                          {version.note || 'Auto-saved snapshot'}
                        </p>

                        <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                          {formatRelativeTimestamp(version.savedAt)} · {words}{' '}
                          {words === 1 ? 'word' : 'words'}
                        </p>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </aside>

            {/* Right Column: Selected Version Preview */}
            {selectedVersion && (
              <div className="flex flex-1 flex-col min-w-0 min-h-0 bg-[#F8FAFC]">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">
                      {selectedVersion.note || 'Auto-saved snapshot'}
                    </p>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      Saved {formatFullTimestamp(selectedVersion.savedAt)} by{' '}
                      {getDisplayUser(selectedVersion.savedBy).name}
                    </p>
                  </div>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => void handleRestore()}
                      disabled={isRestoring}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      {isRestoring ? 'Restoring...' : 'Restore this version'}
                    </button>
                  )}
                </div>

                <div className="flex-1 overflow-y-auto p-4 sm:p-6">
                  <div className="mx-auto max-w-[700px] rounded-xl border border-slate-200 bg-white px-6 sm:px-10 py-8 shadow-sm shadow-slate-900/4">
                    <h3 className="text-xl font-semibold tracking-tight text-slate-900 pb-4 mb-5 border-b border-slate-100">
                      {selectedVersion.title}
                    </h3>
                    <div
                      className={`ajaia-editor ajaia-font-${selectedVersion.fontFamily ?? currentFontFamily}`}
                      dangerouslySetInnerHTML={{
                        __html: selectedVersion.contentHtml || '<p><br></p>',
                      }}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
