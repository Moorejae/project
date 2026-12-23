import { ChangeEvent, DragEvent, useEffect, useRef, useState } from 'react';
import { AlertCircle, Paperclip, Upload, X } from 'lucide-react';
import { formatFileSize, validateAttachmentFile } from '../utils/markdown';

interface AttachmentModalProps {
  isOpen: boolean;
  documentTitle: string;
  onClose: () => void;
  onAttach: (payload: {
    name: string;
    mimeType: string;
    size: number;
    dataUrl: string;
  }) => Promise<void>;
}

export function AttachmentModal({
  isOpen,
  documentTitle,
  onClose,
  onAttach,
}: AttachmentModalProps) {
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) {
      setError(null);
      setIsDragging(false);
      setIsUploading(false);
      return;
    }

    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isUploading) {
        onClose();
      }
    };
    window.document.addEventListener('keydown', handleKey);
    return () => window.document.removeEventListener('keydown', handleKey);
  }, [isOpen, isUploading, onClose]);

  if (!isOpen) return null;

  const processFile = (file: File) => {
    setError(null);
    const validation = validateAttachmentFile({ name: file.name, size: file.size });
    if (!validation.valid) {
      setError(validation.error || 'Please choose a valid attachment file.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setIsUploading(true);
    const reader = new FileReader();

    reader.onload = async () => {
      try {
        const dataUrl = typeof reader.result === 'string' ? reader.result : '';
        if (!dataUrl) {
          throw new Error('Could not read file contents.');
        }
        await onAttach({
          name: file.name,
          mimeType: file.type || 'application/octet-stream',
          size: file.size,
          dataUrl,
        });
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to attach this file. Please try again.'
        );
      } finally {
        setIsUploading(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };

    reader.onerror = () => {
      setIsUploading(false);
      setError('Could not read the selected file. Please try again.');
      if (fileInputRef.current) fileInputRef.current.value = '';
    };

    reader.readAsDataURL(file);
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) processFile(file);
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
    if (file) processFile(file);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 backdrop-blur-[2px] p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isUploading) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="attach-modal-title"
        className="animate-modal-in w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10"
      >
        <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-4 border-b border-slate-100">
          <div className="min-w-0">
            <h2 id="attach-modal-title" className="text-base font-semibold text-slate-900">
              Upload attachment
            </h2>
            <p className="mt-1 text-xs text-slate-500 truncate">
              Attach a reference file to &ldquo;{documentTitle}&rdquo;
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isUploading}
            aria-label="Close attachment dialog"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6">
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
              <Paperclip className="w-5 h-5" />
            </div>

            <p className="text-sm font-medium text-slate-900">
              {isUploading ? 'Uploading attachment...' : 'Drop a file here, or browse'}
            </p>
            <p className="mt-1 text-xs text-slate-500 max-w-xs leading-relaxed">
              PDF, TXT, MD, CSV, JSON, PNG, JPG, WEBP, DOC, or DOCX · Max{' '}
              {formatFileSize(1024 * 1024)} per file.
            </p>

            <input
              ref={fileInputRef}
              id="ajaia-attachment-upload"
              type="file"
              onChange={handleFileChange}
              disabled={isUploading}
              aria-label="Choose a file to attach to this document"
              className="sr-only"
            />
            <label
              htmlFor="ajaia-attachment-upload"
              className={`mt-4 inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-50 hover:border-slate-300 ${
                isUploading ? 'pointer-events-none opacity-60' : 'cursor-pointer'
              }`}
            >
              <Upload className="w-4 h-4 text-slate-500" aria-hidden="true" />
              Choose file
            </label>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-6 py-3.5 rounded-b-xl">
          <span className="text-xs text-slate-500">
            Stored with this document for all collaborators
          </span>
          <button
            type="button"
            onClick={onClose}
            disabled={isUploading}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
