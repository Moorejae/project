import { FormEvent, useEffect, useRef, useState } from 'react';
import { AlertCircle, Pencil, X } from 'lucide-react';
import { validateDocumentTitle } from '../utils/markdown';

interface RenameDocumentModalProps {
  isOpen: boolean;
  currentTitle: string;
  isSaving?: boolean;
  onCancel: () => void;
  onConfirm: (newTitle: string) => void;
}

export function RenameDocumentModal({
  isOpen,
  currentTitle,
  isSaving = false,
  onCancel,
  onConfirm,
}: RenameDocumentModalProps) {
  const [title, setTitle] = useState(currentTitle);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setTitle(currentTitle);
    setError(null);
    const frame = requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) onCancel();
    };
    document.addEventListener('keydown', handleKey);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isOpen, currentTitle, isSaving, onCancel]);

  if (!isOpen) return null;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const validation = validateDocumentTitle(title);
    if (!validation.valid) {
      setError(validation.error || 'Document title cannot be empty.');
      return;
    }
    onConfirm(validation.trimmed);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 backdrop-blur-[2px] p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSaving) onCancel();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="rename-doc-title"
        className="animate-modal-in w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10"
      >
        <form onSubmit={handleSubmit} noValidate>
          <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-3">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 border border-indigo-100">
                <Pencil className="w-4 h-4" />
              </div>
              <h2 id="rename-doc-title" className="text-base font-semibold text-slate-900">
                Rename document
              </h2>
            </div>
            <button
              type="button"
              onClick={onCancel}
              disabled={isSaving}
              aria-label="Close dialog"
              className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="px-6 pb-5">
            <label
              htmlFor="rename-doc-input"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Document name
            </label>
            <input
              ref={inputRef}
              id="rename-doc-input"
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (error) setError(null);
              }}
              disabled={isSaving}
              aria-invalid={Boolean(error)}
              placeholder="Enter document name"
              className={`w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                error
                  ? 'border-red-300 focus:border-red-500 focus:ring-red-500/20'
                  : 'border-slate-200 focus:border-indigo-500 focus:ring-indigo-500/20'
              }`}
            />
            {error && (
              <p role="alert" className="mt-2 flex items-center gap-1.5 text-xs text-red-600">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 bg-slate-50/70 px-6 py-3.5 rounded-b-xl">
            <button
              type="button"
              onClick={onCancel}
              disabled={isSaving}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              {isSaving ? 'Saving...' : 'Save name'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
