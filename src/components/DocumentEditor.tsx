import { KeyboardEvent, useCallback, useEffect, useRef, useState } from 'react';
import {
  ALargeSmall,
  AlertCircle,
  ArrowLeft,
  Bold,
  Check,
  ChevronDown,
  Italic,
  List,
  ListOrdered,
  Loader2,
  Save,
  Share2,
  Type,
  Underline,
} from 'lucide-react';
import { Document, DocumentFont, User } from '../types/document';
import { getDisplayUser } from '../services/documentService';
import { countWords, formatFullTimestamp, validateDocumentTitle } from '../utils/markdown';
import { AvatarBadge } from './AvatarBadge';
import { UserSwitcher } from './UserSwitcher';

interface DocumentEditorProps {
  document: Document;
  activeUser: User;
  users: User[];
  onSelectUser: (user: User) => void;
  onBack: () => void;
  onSaveDocument: (updates: {
    title?: string;
    contentHtml?: string;
    fontFamily?: DocumentFont;
  }) => Promise<Document>;
  onOpenShare: () => void;
}

type TextBlockStyle = 'p' | 'h1' | 'h2';
type SaveStatus = 'saved' | 'saving' | 'dirty' | 'error';

interface ActiveFormats {
  block: TextBlockStyle;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  bulletList: boolean;
  numberedList: boolean;
}

const DEFAULT_FORMATS: ActiveFormats = {
  block: 'p',
  bold: false,
  italic: false,
  underline: false,
  bulletList: false,
  numberedList: false,
};

const AUTOSAVE_DEBOUNCE_MS = 600;

export function DocumentEditor({
  document: doc,
  activeUser,
  users,
  onSelectUser,
  onBack,
  onSaveDocument,
  onOpenShare,
}: DocumentEditorProps) {
  const [title, setTitle] = useState(doc.title);
  const [fontFamily, setFontFamily] = useState<DocumentFont>(doc.fontFamily ?? 'sans');
  const [titleError, setTitleError] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [wordCount, setWordCount] = useState(() => countWords(doc.contentHtml));
  const [lastSavedAt, setLastSavedAt] = useState(doc.updatedAt);
  const [formats, setFormats] = useState<ActiveFormats>(DEFAULT_FORMATS);

  const editorRef = useRef<HTMLDivElement>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingTitleRef = useRef<string>(doc.title);
  const pendingHtmlRef = useRef<string>(doc.contentHtml);
  const lastSavedTitleRef = useRef<string>(doc.title);
  const lastSavedHtmlRef = useRef<string>(doc.contentHtml);
  const isMountedRef = useRef(true);
  const currentDocIdRef = useRef(doc.id);

  const isOwner = doc.ownerEmail.toLowerCase() === activeUser.email.toLowerCase();
  const ownerUser = getDisplayUser(doc.ownerEmail);
  const participantCount = 1 + doc.shares.length;

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  // Initialize editor DOM only when switching documents
  useEffect(() => {
    currentDocIdRef.current = doc.id;
    setTitle(doc.title);
    setFontFamily(doc.fontFamily ?? 'sans');
    setTitleError(null);
    setSaveStatus('saved');
    setLastSavedAt(doc.updatedAt);
    pendingTitleRef.current = doc.title;
    pendingHtmlRef.current = doc.contentHtml;
    lastSavedTitleRef.current = doc.title;
    lastSavedHtmlRef.current = doc.contentHtml;
    setWordCount(countWords(doc.contentHtml));

    if (editorRef.current) {
      editorRef.current.innerHTML = doc.contentHtml || '<p><br></p>';
    }
  }, [doc.id]);

  // Keep lastSavedAt fresh if metadata updated externally (e.g. sharing changed)
  useEffect(() => {
    setLastSavedAt(doc.updatedAt);
  }, [doc.updatedAt]);

  const flushSave = useCallback(async () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }

    const nextTitle = pendingTitleRef.current;
    const nextHtml = pendingHtmlRef.current;
    const titleValidation = validateDocumentTitle(nextTitle);

    const hasTitleChange =
      titleValidation.valid && titleValidation.trimmed !== lastSavedTitleRef.current;
    const hasHtmlChange = nextHtml !== lastSavedHtmlRef.current;

    if (!titleValidation.valid) {
      if (isMountedRef.current) {
        setTitleError(titleValidation.error || 'Document title cannot be empty.');
        setSaveStatus('error');
      }
      // Still persist body changes safely if content changed
      if (hasHtmlChange) {
        try {
          const saved = await onSaveDocument({ contentHtml: nextHtml });
          lastSavedHtmlRef.current = nextHtml;
          if (isMountedRef.current) {
            setLastSavedAt(saved.updatedAt);
          }
        } catch {
          // Keep error state visible
        }
      }
      return;
    }

    if (!hasTitleChange && !hasHtmlChange) {
      if (isMountedRef.current) {
        setSaveStatus('saved');
      }
      return;
    }

    if (isMountedRef.current) {
      setSaveStatus('saving');
    }

    try {
      const updates: { title?: string; contentHtml?: string } = {};
      if (hasTitleChange) updates.title = titleValidation.trimmed;
      if (hasHtmlChange) updates.contentHtml = nextHtml;

      const saved = await onSaveDocument(updates);
      if (hasTitleChange) lastSavedTitleRef.current = titleValidation.trimmed;
      if (hasHtmlChange) lastSavedHtmlRef.current = nextHtml;

      if (isMountedRef.current && currentDocIdRef.current === doc.id) {
        setLastSavedAt(saved.updatedAt);
        const stillDirty =
          pendingTitleRef.current.trim() !== lastSavedTitleRef.current ||
          pendingHtmlRef.current !== lastSavedHtmlRef.current;
        setSaveStatus(stillDirty ? 'dirty' : 'saved');
      }
    } catch {
      if (isMountedRef.current) {
        setSaveStatus('error');
      }
    }
  }, [doc.id, onSaveDocument]);

  const scheduleAutosave = useCallback(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    setSaveStatus('dirty');
    debounceTimerRef.current = setTimeout(() => {
      void flushSave();
    }, AUTOSAVE_DEBOUNCE_MS);
  }, [flushSave]);

  const updateToolbarState = useCallback(() => {
    const editorEl = editorRef.current;
    if (!editorEl) return;

    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return;

    const anchorNode = selection.anchorNode;
    if (!anchorNode || !editorEl.contains(anchorNode)) return;

    let block: TextBlockStyle = 'p';
    try {
      const rawBlock = (window.document.queryCommandValue('formatBlock') || '')
        .toLowerCase()
        .replace(/[<>]/g, '');
      if (rawBlock === 'h1') block = 'h1';
      else if (rawBlock === 'h2') block = 'h2';
      else block = 'p';

      setFormats({
        block,
        bold: window.document.queryCommandState('bold'),
        italic: window.document.queryCommandState('italic'),
        underline: window.document.queryCommandState('underline'),
        bulletList: window.document.queryCommandState('insertUnorderedList'),
        numberedList: window.document.queryCommandState('insertOrderedList'),
      });
    } catch {
      // Ignore queryCommand errors in non-supporting contexts
    }
  }, []);

  useEffect(() => {
    const handleSelectionChange = () => updateToolbarState();
    window.document.addEventListener('selectionchange', handleSelectionChange);
    return () => {
      window.document.removeEventListener('selectionchange', handleSelectionChange);
    };
  }, [updateToolbarState]);

  const handleEditorInput = () => {
    if (!editorRef.current) return;
    const html = editorRef.current.innerHTML;
    pendingHtmlRef.current = html;
    setWordCount(countWords(html));
    updateToolbarState();
    scheduleAutosave();
  };

  const handleTitleChange = (value: string) => {
    setTitle(value);
    pendingTitleRef.current = value;
    const validation = validateDocumentTitle(value);
    if (!validation.valid) {
      setTitleError(validation.error || 'Document title cannot be empty.');
      setSaveStatus('error');
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      return;
    }
    setTitleError(null);
    scheduleAutosave();
  };

  const handleTitleBlur = () => {
    const validation = validateDocumentTitle(title);
    if (!validation.valid) {
      setTitleError(validation.error || 'Document title cannot be empty.');
      setSaveStatus('error');
      return;
    }
    void flushSave();
  };

  const ensureEditorFocus = () => {
    if (!editorRef.current) return;
    const selection = window.getSelection();
    if (
      !selection ||
      selection.rangeCount === 0 ||
      !editorRef.current.contains(selection.anchorNode)
    ) {
      editorRef.current.focus();
      const range = window.document.createRange();
      range.selectNodeContents(editorRef.current);
      range.collapse(false);
      selection?.removeAllRanges();
      selection?.addRange(range);
    }
  };

  const applyCommand = (command: string, value?: string) => {
    ensureEditorFocus();
    window.document.execCommand(command, false, value);
    handleEditorInput();
    updateToolbarState();
  };

  const applyBlockStyle = (style: TextBlockStyle) => {
    ensureEditorFocus();
    const tag = style === 'h1' ? 'H1' : style === 'h2' ? 'H2' : 'P';
    window.document.execCommand('formatBlock', false, tag);
    handleEditorInput();
    updateToolbarState();
  };

  const handleFontFamilyChange = async (nextFont: DocumentFont) => {
    setFontFamily(nextFont);
    setSaveStatus('saving');
    try {
      const saved = await onSaveDocument({ fontFamily: nextFont });
      if (isMountedRef.current && currentDocIdRef.current === doc.id) {
        setLastSavedAt(saved.updatedAt);
        setSaveStatus('saved');
      }
    } catch {
      if (isMountedRef.current) {
        setSaveStatus('error');
      }
    }
  };

  const handleEditorKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const isMod = event.metaKey || event.ctrlKey;
    if (!isMod) return;

    const key = event.key.toLowerCase();
    if (key === 'b') {
      event.preventDefault();
      applyCommand('bold');
    } else if (key === 'i') {
      event.preventDefault();
      applyCommand('italic');
    } else if (key === 'u') {
      event.preventDefault();
      applyCommand('underline');
    } else if (key === 's') {
      event.preventDefault();
      void flushSave();
    }
  };

  const handleBackClick = async () => {
    if (saveStatus === 'dirty' || saveStatus === 'saving') {
      await flushSave();
    }
    onBack();
  };

  const handleShareClick = async () => {
    if (saveStatus === 'dirty') {
      await flushSave();
    }
    onOpenShare();
  };

  const toolbarBtnClass = (active: boolean) =>
    `inline-flex h-8 w-8 items-center justify-center rounded-md border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 ${
      active
        ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
        : 'border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }`;

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex min-h-16 max-w-[1440px] flex-wrap sm:flex-nowrap items-center justify-between gap-3 px-3 sm:px-5 py-2">
          {/* Left: Back & Title Input */}
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => void handleBackClick()}
              aria-label="Back to Dashboard"
              className="inline-flex h-9 w-9 sm:w-auto items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-0 sm:px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 shrink-0 whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4 text-slate-500" aria-hidden="true" />
              <span className="hidden lg:inline">Dashboard</span>
            </button>

            <div className="min-w-0 flex-1 max-w-md">
              <label htmlFor="doc-title-input" className="sr-only">
                Document title
              </label>
              <input
                id="doc-title-input"
                type="text"
                value={title}
                onChange={(e) => handleTitleChange(e.target.value)}
                onBlur={handleTitleBlur}
                placeholder="Untitled Document"
                aria-invalid={Boolean(titleError)}
                className={`w-full rounded-md border px-2.5 py-1.5 text-[15px] sm:text-base font-semibold tracking-tight text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2 ${
                  titleError
                    ? 'border-red-300 bg-red-50/40 focus:border-red-500 focus:ring-red-500/20'
                    : 'border-transparent hover:border-slate-200 focus:border-indigo-500 focus:bg-white focus:ring-indigo-500/20'
                }`}
              />
              {titleError && (
                <p
                  role="alert"
                  className="mt-0.5 flex items-center gap-1 px-1 text-[11px] font-medium text-red-600"
                >
                  <AlertCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>{titleError}</span>
                </p>
              )}
            </div>
          </div>

          {/* Right: Save Status, Save, Share, Switcher */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <div
              role="status"
              aria-live="polite"
              className="hidden md:flex items-center gap-1.5 text-xs font-medium px-2 whitespace-nowrap"
            >
              {saveStatus === 'saving' && (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600" aria-hidden="true" />
                  <span className="text-slate-600">Saving...</span>
                </>
              )}
              {saveStatus === 'saved' && (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                  <span className="text-slate-600">All changes saved</span>
                </>
              )}
              {saveStatus === 'dirty' && (
                <span className="text-amber-700">Unsaved changes</span>
              )}
              {saveStatus === 'error' && (
                <>
                  <AlertCircle className="w-3.5 h-3.5 text-red-600" aria-hidden="true" />
                  <span className="text-red-600">
                    {titleError ? 'Title required' : 'Save failed'}
                  </span>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => void flushSave()}
              disabled={saveStatus === 'saving'}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition-colors disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 whitespace-nowrap shrink-0"
            >
              <Save className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
              <span>Save</span>
            </button>

            <button
              type="button"
              onClick={() => void handleShareClick()}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3 sm:px-3.5 py-2 text-xs sm:text-sm font-medium text-white hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 whitespace-nowrap shrink-0"
            >
              <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Share</span>
              <span
                aria-label={`${participantCount} participants`}
                className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-white/15 px-1.5 text-[11px] font-semibold tabular-nums text-white"
              >
                {participantCount}
              </span>
            </button>

            <div className="hidden xl:block">
              <UserSwitcher
                users={users}
                activeUser={activeUser}
                onSelectUser={onSelectUser}
              />
            </div>
          </div>
        </div>

        {/* Sticky Formatting Toolbar */}
        <div className="border-t border-slate-100 bg-slate-50/90 backdrop-blur-sm">
          <div
            role="toolbar"
            aria-label="Text formatting toolbar"
            className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 overflow-x-auto px-3 sm:px-5 py-1.5"
          >
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {/* Text Style Selector with visible icon */}
              <div className="relative flex items-center">
                <ALargeSmall
                  className="pointer-events-none absolute left-2.5 w-4 h-4 text-slate-500"
                  aria-hidden="true"
                />
                <label htmlFor="text-style-select" className="sr-only">
                  Text style
                </label>
                <select
                  id="text-style-select"
                  value={formats.block}
                  onChange={(e) => applyBlockStyle(e.target.value as TextBlockStyle)}
                  className="h-8 appearance-none rounded-md border border-slate-200 bg-white pl-8 pr-7 text-xs font-medium text-slate-700 hover:border-slate-300 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                >
                  <option value="p">Normal Text</option>
                  <option value="h1">Heading 1</option>
                  <option value="h2">Heading 2</option>
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-2 w-3.5 h-3.5 text-slate-400"
                  aria-hidden="true"
                />
              </div>

              {/* Font Family Selector with visible Font (Type) icon */}
              <div className="relative flex items-center">
                <Type
                  className="pointer-events-none absolute left-2.5 w-3.5 h-3.5 text-slate-500"
                  aria-hidden="true"
                />
                <label htmlFor="font-family-select" className="sr-only">
                  Font family
                </label>
                <select
                  id="font-family-select"
                  aria-label="Font family"
                  title="Change document font"
                  value={fontFamily}
                  onChange={(e) => void handleFontFamilyChange(e.target.value as DocumentFont)}
                  className="h-8 appearance-none rounded-md border border-slate-200 bg-white pl-7 pr-6 text-xs font-medium text-slate-700 hover:border-slate-300 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                >
                  <option value="sans">Sans</option>
                  <option value="serif">Serif</option>
                  <option value="mono">Mono</option>
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-1.5 w-3.5 h-3.5 text-slate-400"
                  aria-hidden="true"
                />
              </div>

              <div className="h-5 w-px bg-slate-200 mx-0.5" aria-hidden="true" />

              {/* Inline Formatting */}
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => applyCommand('bold')}
                aria-label="Bold (Ctrl+B)"
                aria-pressed={formats.bold}
                title="Bold (Ctrl/Cmd+B)"
                className={toolbarBtnClass(formats.bold)}
              >
                <Bold className="w-4 h-4" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => applyCommand('italic')}
                aria-label="Italic (Ctrl+I)"
                aria-pressed={formats.italic}
                title="Italic (Ctrl/Cmd+I)"
                className={toolbarBtnClass(formats.italic)}
              >
                <Italic className="w-4 h-4" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => applyCommand('underline')}
                aria-label="Underline (Ctrl+U)"
                aria-pressed={formats.underline}
                title="Underline (Ctrl/Cmd+U)"
                className={toolbarBtnClass(formats.underline)}
              >
                <Underline className="w-4 h-4" />
              </button>

              <div className="h-5 w-px bg-slate-200 mx-0.5" aria-hidden="true" />

              {/* Lists */}
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => applyCommand('insertUnorderedList')}
                aria-label="Bulleted list"
                aria-pressed={formats.bulletList}
                title="Bulleted list"
                className={toolbarBtnClass(formats.bulletList)}
              >
                <List className="w-4 h-4" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => applyCommand('insertOrderedList')}
                aria-label="Numbered list"
                aria-pressed={formats.numberedList}
                title="Numbered list"
                className={toolbarBtnClass(formats.numberedList)}
              >
                <ListOrdered className="w-4 h-4" />
              </button>
            </div>

            {/* Compact mobile save status */}
            <div className="md:hidden text-[11px] font-medium text-slate-500 whitespace-nowrap shrink-0">
              {saveStatus === 'saving'
                ? 'Saving...'
                : saveStatus === 'saved'
                  ? 'Saved'
                  : saveStatus === 'dirty'
                    ? 'Unsaved'
                    : 'Check title'}
            </div>

            {/* Subtle editor metadata on desktop */}
            <div className="hidden md:flex items-center gap-2 text-xs text-slate-500 tabular-nums whitespace-nowrap shrink-0">
              <span>
                {wordCount} {wordCount === 1 ? 'word' : 'words'}
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* Editor Canvas Area */}
      <main className="flex-1 px-3 sm:px-6 lg:px-8 py-6 sm:py-10">
        <div className="mx-auto max-w-[820px]">
          {!isOwner && (
            <div className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600">
              <div className="flex items-center gap-2 min-w-0">
                <AvatarBadge user={ownerUser} size="xs" />
                <span className="truncate">
                  Owned by <strong className="font-semibold text-slate-900">{ownerUser.name}</strong> · Shared with you to edit
                </span>
              </div>
              <button
                type="button"
                onClick={() => void handleShareClick()}
                className="font-medium text-indigo-600 hover:text-indigo-700 whitespace-nowrap shrink-0"
              >
                View access
              </button>
            </div>
          )}

          {/* Crisp White Paper Sheet */}
          <div className="rounded-xl border border-slate-200 bg-white shadow-sm shadow-slate-900/4 px-6 sm:px-14 py-10 sm:py-14 min-h-[68vh]">
            <div
              ref={editorRef}
              contentEditable
              suppressContentEditableWarning
              role="textbox"
              aria-multiline="true"
              aria-label="Document content editor"
              data-placeholder="Start writing your document..."
              onInput={handleEditorInput}
              onKeyDown={handleEditorKeyDown}
              onKeyUp={updateToolbarState}
              onMouseUp={updateToolbarState}
              onBlur={() => {
                if (saveStatus === 'dirty') {
                  void flushSave();
                }
              }}
              className={`ajaia-editor ajaia-font-${fontFamily} min-h-[55vh]`}
            />
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-400 tabular-nums">
            <span>
              {isOwner ? 'You own this document' : `Owned by ${ownerUser.name}`}
            </span>
            <span>Last saved {formatFullTimestamp(lastSavedAt)}</span>
          </div>
        </div>
      </main>
    </div>
  );
}
