import { ChangeEvent, DragEvent, useEffect, useRef, useState } from 'react';
import { AlertCircle, FileText, Upload, X } from 'lucide-react';
import {
  DraftImportMode,
  markdownToSafeHtml,
  plainTextToSafeHtml,
  validateImportFile,
} from '../utils/markdown';

interface ImportModalProps {
  isOpen: boolean;
  mode?: 'new' | 'draft';
  targetWorkspaceName?: string;
  targetDocumentTitle?: string;
  onClose: () => void;
  onImport: (payload: {
    title: string;
    contentHtml: string;
    fileName: string;
    insertMode?: DraftImportMode;
  }) => Promise<void>;
}

export function ImportModal({
  isOpen,
  mode = 'new',
  targetWorkspaceName,
  targetDocumentTitle,
  onClose,
  onImport,
}: ImportModalProps) {
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isReading, setIsReading] = useState(false);
  const [insertMode, setInsertMode] = useState<DraftImportMode>('append');
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) {
      setError(null);
      setIsDragging(false);
      setIsReading(false);
      setInsertMode('append');
      return;
    }

    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isReading) {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [isOpen, isReading, onClose]);

  if (!isOpen) return null;

  const isDraftMode = mode === 'draft';
  const inputId = isDraftMode ? 'ajaia-draft-file-import' : 'ajaia-file-import';

  const processFile = (file: File) => {
    setError(null);
    const validation = validateImportFile({ name: file.name, size: file.size });
    if (!validation.valid || !validation.extension || !validation.suggestedTitle) {
      setError(validation.error || 'Please choose a valid .txt or .md file.');
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      return;
    }

    setIsReading(true);
    const reader = new FileReader();

    reader.onload = async () => {
      try {
        const text = typeof reader.result === 'string' ? reader.result : '';
        const contentHtml =
          validation.extension === '.md'
            ? markdownToSafeHtml(text)
            : plainTextToSafeHtml(text);

        await onImport({
          title: validation.suggestedTitle!,
          contentHtml,
          fileName: file.name,
          insertMode: isDraftMode ? insertMode : undefined,
        });
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Unable to import this file. Please try again.'
        );
      } finally {
        setIsReading(false);
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }
      }
    };

    reader.onerror = () => {
      setIsReading(false);
      setError('Could not read the selected file. Please try again.');
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    };

    reader.readAsText(file);
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 backdrop-blur-[2px] p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isReading) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-modal-title"
        className="animate-modal-in w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10"
      >
        <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-4 border-b border-slate-100">
          <div className="min-w-0">
            <h2 id="import-modal-title" className="text-base font-semibold text-slate-900 truncate">
              {isDraftMode
                ? 'Import content into draft'
                : targetWorkspaceName
                  ? `Import into ${targetWorkspaceName}`
                  : 'Import document'}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Supported formats: .txt and .md (Max 2MB)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isReading}
            aria-label="Close import dialog"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {isDraftMode && (
            <fieldset>
              <legend className="text-xs font-medium text-slate-700 mb-2">
                How should imported content be added?
              </legend>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  role="radio"
                  aria-checked={insertMode === 'append'}
                  onClick={() => setInsertMode('append')}
                  className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                    insertMode === 'append'
                      ? 'border-indigo-500 bg-indigo-50/70 text-indigo-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <p className="text-xs font-semibold">Append to draft</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">Keep existing text</p>
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={insertMode === 'replace'}
                  onClick={() => setInsertMode('replace')}
                  className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                    insertMode === 'replace'
                      ? 'border-indigo-500 bg-indigo-50/70 text-indigo-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <p className="text-xs font-semibold">Replace draft</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">Overwrite body text</p>
                </button>
              </div>
            </fieldset>
          )}

          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`relative flex flex-col items-center justify-center rounded-xl border border-dashed px-6 py-10 text-center transition-colors ${
              isDragging
                ? 'border-indigo-500 bg-indigo-50/60'
                : error
                  ? 'border-red-300 bg-red-50/30'
                  : 'border-slate-300 bg-slate-50/70 hover:bg-slate-50'
            }`}
          >
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-xs">
              <Upload className="w-5 h-5" />
            </div>

            <p className="text-sm font-medium text-slate-900">
              {isReading ? 'Importing file...' : 'Drop your file here, or browse'}
            </p>
            <p className="mt-1 text-xs text-slate-500 max-w-xs">
              Markdown headings, bold, italic, and bullet lists are converted automatically.
            </p>

            <input
              ref={fileInputRef}
              id={inputId}
              type="file"
              onChange={handleFileChange}
              disabled={isReading}
              aria-label="Choose a .txt or .md file to import"
              className="sr-only"
            />
            <label
              htmlFor={inputId}
              className={`mt-4 inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-50 hover:border-slate-300 ${
                isReading ? 'pointer-events-none opacity-60' : 'cursor-pointer'
              }`}
            >
              <FileText className="w-4 h-4 text-slate-500" aria-hidden="true" />
              Choose file
            </label>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-6 py-3.5 rounded-b-xl">
          <span className="text-xs text-slate-500 truncate pr-2">
            {isDraftMode
              ? `Inserts into "${targetDocumentTitle || 'current draft'}"`
              : targetWorkspaceName
                ? `Visible to all members of ${targetWorkspaceName}`
                : 'Creates a new document owned by you'}
          </span>
          <button
            type="button"
            onClick={onClose}
            disabled={isReading}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
