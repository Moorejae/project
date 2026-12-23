export const MAX_IMPORT_FILE_SIZE_BYTES = 2 * 1024 * 1024; // 2MB
export const ALLOWED_IMPORT_EXTENSIONS = ['.txt', '.md'] as const;
export const MAX_ATTACHMENT_SIZE_BYTES = 1 * 1024 * 1024; // 1MB per attachment (localStorage-safe)
export const ALLOWED_ATTACHMENT_EXTENSIONS = [
  '.pdf',
  '.txt',
  '.md',
  '.csv',
  '.json',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.doc',
  '.docx',
] as const;

export type DraftImportMode = 'append' | 'replace';

export interface FileValidationResult {
  valid: boolean;
  error?: string;
  extension?: '.txt' | '.md';
  suggestedTitle?: string;
}

export interface TitleValidationResult {
  valid: boolean;
  error?: string;
  trimmed: string;
}

export interface EmailValidationResult {
  valid: boolean;
  error?: string;
  normalized: string;
}

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatInlineMarkdown(escapedLine: string): string {
  // Bold first (**text** or __text__), then italic (*text* or _text_)
  let result = escapedLine;
  result = result.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  result = result.replace(/__(.+?)__/g, '<strong>$1</strong>');
  result = result.replace(/(?<!\*)\*([^*\n]+?)\*(?!\*)/g, '<em>$1</em>');
  result = result.replace(/(?<!\w)_([^_\n]+?)_(?!\w)/g, '<em>$1</em>');
  return result;
}

/**
 * Converts basic Markdown syntax (# headings, ## headings, **bold**, *italic*,
 * - bullet lists, 1. numbered lists) into clean, XSS-safe HTML.
 */
export function markdownToSafeHtml(source: string): string {
  const normalized = source.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  if (!normalized.trim()) {
    return '<p><br></p>';
  }

  const lines = normalized.split('\n');
  const htmlParts: string[] = [];
  let inBulletList = false;
  let inOrderedList = false;
  let paragraphLines: string[] = [];

  const flushParagraph = () => {
    if (paragraphLines.length === 0) return;
    const joined = paragraphLines.join('<br>');
    htmlParts.push(`<p>${joined}</p>`);
    paragraphLines = [];
  };

  const closeLists = () => {
    if (inBulletList) {
      htmlParts.push('</ul>');
      inBulletList = false;
    }
    if (inOrderedList) {
      htmlParts.push('</ol>');
      inOrderedList = false;
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    const trimmed = line.trim();

    if (!trimmed) {
      flushParagraph();
      closeLists();
      continue;
    }

    const h2Match = trimmed.match(/^#{2,6}\s+(.+)$/);
    if (h2Match) {
      flushParagraph();
      closeLists();
      htmlParts.push(`<h2>${formatInlineMarkdown(escapeHtml(h2Match[1].trim()))}</h2>`);
      continue;
    }

    const h1Match = trimmed.match(/^#\s+(.+)$/);
    if (h1Match) {
      flushParagraph();
      closeLists();
      htmlParts.push(`<h1>${formatInlineMarkdown(escapeHtml(h1Match[1].trim()))}</h1>`);
      continue;
    }

    const bulletMatch = trimmed.match(/^[-*]\s+(.+)$/);
    if (bulletMatch) {
      flushParagraph();
      if (inOrderedList) {
        htmlParts.push('</ol>');
        inOrderedList = false;
      }
      if (!inBulletList) {
        htmlParts.push('<ul>');
        inBulletList = true;
      }
      htmlParts.push(`<li>${formatInlineMarkdown(escapeHtml(bulletMatch[1].trim()))}</li>`);
      continue;
    }

    const orderedMatch = trimmed.match(/^\d+\.\s+(.+)$/);
    if (orderedMatch) {
      flushParagraph();
      if (inBulletList) {
        htmlParts.push('</ul>');
        inBulletList = false;
      }
      if (!inOrderedList) {
        htmlParts.push('<ol>');
        inOrderedList = true;
      }
      htmlParts.push(`<li>${formatInlineMarkdown(escapeHtml(orderedMatch[1].trim()))}</li>`);
      continue;
    }

    closeLists();
    paragraphLines.push(formatInlineMarkdown(escapeHtml(trimmed)));
  }

  flushParagraph();
  closeLists();

  return htmlParts.join('');
}

/**
 * Converts plain .txt content into safe HTML paragraphs preserving line breaks.
 */
export function plainTextToSafeHtml(source: string): string {
  const normalized = source.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  if (!normalized.trim()) {
    return '<p><br></p>';
  }

  const blocks = normalized.split(/\n{2,}/);
  return blocks
    .map((block) => {
      const escapedLines = block.split('\n').map((line) => escapeHtml(line));
      return `<p>${escapedLines.join('<br>')}</p>`;
    })
    .join('');
}

export function validateImportFile(file: { name: string; size: number }): FileValidationResult {
  const name = (file.name || '').trim();
  const lower = name.toLowerCase();

  const dotIndex = lower.lastIndexOf('.');
  const extension = dotIndex >= 0 ? lower.slice(dotIndex) : '';

  if (extension !== '.txt' && extension !== '.md') {
    const shownExt = extension || 'unknown';
    return {
      valid: false,
      error: `Unsupported file type "${shownExt}". Please upload a .txt or .md file.`,
    };
  }

  if (file.size > MAX_IMPORT_FILE_SIZE_BYTES) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
    return {
      valid: false,
      error: `File is too large (${sizeMb} MB). Maximum supported size is 2MB.`,
    };
  }

  const baseName = name.slice(0, name.length - extension.length).trim();
  const cleanedTitle = baseName.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();

  return {
    valid: true,
    extension,
    suggestedTitle: cleanedTitle || 'Imported Document',
  };
}

export interface AttachmentValidationResult {
  valid: boolean;
  error?: string;
  extension?: string;
}

export function validateAttachmentFile(file: {
  name: string;
  size: number;
}): AttachmentValidationResult {
  const name = (file.name || '').trim();
  const lower = name.toLowerCase();
  const dotIndex = lower.lastIndexOf('.');
  const extension = dotIndex >= 0 ? lower.slice(dotIndex) : '';

  if (
    !(ALLOWED_ATTACHMENT_EXTENSIONS as readonly string[]).includes(extension)
  ) {
    const shownExt = extension || 'unknown';
    return {
      valid: false,
      error: `Unsupported attachment type "${shownExt}". Allowed: PDF, TXT, MD, CSV, JSON, PNG, JPG, WEBP, DOC, or DOCX.`,
    };
  }

  if (file.size === 0) {
    return {
      valid: false,
      error: 'The selected file is empty and cannot be attached.',
    };
  }

  if (file.size > MAX_ATTACHMENT_SIZE_BYTES) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
    return {
      valid: false,
      error: `Attachment is too large (${sizeMb} MB). Maximum supported size is 1MB per file.`,
    };
  }

  return { valid: true, extension };
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace(/\.0$/, '')} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2).replace(/\.00$/, '')} MB`;
}

/**
 * Merges imported safe HTML into an existing document draft.
 */
export function mergeDraftHtml(
  existingHtml: string,
  importedHtml: string,
  mode: DraftImportMode
): string {
  const safeImported = importedHtml.trim() || '<p><br></p>';
  if (mode === 'replace') {
    return safeImported;
  }

  const trimmedExisting = existingHtml.trim();
  const plainExisting = trimmedExisting
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .trim();

  if (!plainExisting) {
    return safeImported;
  }

  return `${trimmedExisting}<p><br></p>${safeImported}`;
}

export function validateDocumentTitle(title: string): TitleValidationResult {
  const trimmed = title.trim();
  if (!trimmed) {
    return {
      valid: false,
      error: 'Document title cannot be empty.',
      trimmed: '',
    };
  }
  if (trimmed.length > 140) {
    return {
      valid: false,
      error: 'Document title must be 140 characters or fewer.',
      trimmed,
    };
  }
  return { valid: true, trimmed };
}

export function validateShareEmail(
  email: string,
  ownerEmail: string,
  existingShareEmails: string[]
): EmailValidationResult {
  const normalized = email.trim().toLowerCase();
  if (!normalized) {
    return { valid: false, error: 'Please enter an email address.', normalized: '' };
  }
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailPattern.test(normalized)) {
    return {
      valid: false,
      error: 'Please enter a valid email address (e.g. name@ajaia.test).',
      normalized,
    };
  }
  if (normalized === ownerEmail.toLowerCase()) {
    return {
      valid: false,
      error: 'This user already owns the document.',
      normalized,
    };
  }
  if (existingShareEmails.some((e) => e.toLowerCase() === normalized)) {
    return {
      valid: false,
      error: 'This user already has access to the document.',
      normalized,
    };
  }
  return { valid: true, normalized };
}

/**
 * Extracts a clean plain-text preview snippet from document HTML.
 */
export function extractPreviewSnippet(
  html: string,
  maxLength = 150,
  titleToStrip?: string
): string {
  let cleaned = html;
  if (titleToStrip) {
    const normalizedTitle = titleToStrip.trim().toLowerCase();
    const h1Match = cleaned.match(/^\s*<h1[^>]*>([\s\S]*?)<\/h1>/i);
    if (h1Match) {
      const h1Text = h1Match[1]
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();
      if (
        h1Text === normalizedTitle ||
        normalizedTitle.startsWith(h1Text) ||
        h1Text.startsWith(normalizedTitle)
      ) {
        cleaned = cleaned.slice(h1Match[0].length);
      }
    }
  }

  const stripped = cleaned
    .replace(/<\/(p|div|h1|h2|h3|h4|h5|h6|li|br)\s*>/gi, ' ')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();

  if (!stripped) {
    return 'Empty document — click to start writing.';
  }
  if (stripped.length <= maxLength) {
    return stripped;
  }
  return `${stripped.slice(0, maxLength).trimEnd()}...`;
}

export function countWords(html: string): number {
  const plain = html
    .replace(/<\/(p|div|h1|h2|h3|li)\s*>/gi, ' ')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!plain) return 0;
  return plain.split(' ').length;
}

export function formatRelativeTimestamp(isoDate: string, nowMs: number = Date.now()): string {
  const timestamp = Date.parse(isoDate);
  if (Number.isNaN(timestamp)) return 'Recently';

  const diffSeconds = Math.floor((nowMs - timestamp) / 1000);
  if (diffSeconds < 45) return 'Just now';
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;

  return new Date(timestamp).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatFullTimestamp(isoDate: string): string {
  const timestamp = Date.parse(isoDate);
  if (Number.isNaN(timestamp)) return '';
  return new Date(timestamp).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}
