function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&rsquo;|&lsquo;/gi, "'")
    .replace(/&rdquo;|&ldquo;/gi, '"')
    .replace(/&ndash;/gi, '–')
    .replace(/&mdash;/gi, '—')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&amp;/gi, '&');
}

function inlineHtmlToMarkdown(html: string): string {
  let out = html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<(strong|b)[^>]*>([\s\S]*?)<\/\1>/gi, '**$2**')
    .replace(/<(em|i)[^>]*>([\s\S]*?)<\/\1>/gi, '*$2*')
    .replace(/<u[^>]*>([\s\S]*?)<\/u>/gi, '$1')
    .replace(/<[^>]+>/g, '');
  out = decodeHtmlEntities(out);
  return out
    .replace(/\*\*\s+\*\*/g, ' ')
    .replace(/\*\s+\*/g, ' ')
    .trim();
}

/**
 * Converts rich document HTML into clean, readable Markdown.
 */
export function htmlToMarkdown(html: string, title?: string): string {
  const blocks: string[] = [];
  const blockPattern = /<(h[1-6]|p|ul|ol|div)[^>]*>([\s\S]*?)<\/\1>/gi;

  let matched = false;
  let match: RegExpExecArray | null;
  while ((match = blockPattern.exec(html)) !== null) {
    matched = true;
    const tag = match[1].toLowerCase();
    const inner = match[2];

    if (tag === 'h1') {
      const text = inlineHtmlToMarkdown(inner);
      if (text) blocks.push(`# ${text}`);
    } else if (tag === 'h2') {
      const text = inlineHtmlToMarkdown(inner);
      if (text) blocks.push(`## ${text}`);
    } else if (tag === 'h3' || tag === 'h4' || tag === 'h5' || tag === 'h6') {
      const level = Number(tag[1]);
      const text = inlineHtmlToMarkdown(inner);
      if (text) blocks.push(`${'#'.repeat(level)} ${text}`);
    } else if (tag === 'ul') {
      const items: string[] = [];
      const liPattern = /<li[^>]*>([\s\S]*?)<\/li>/gi;
      let liMatch: RegExpExecArray | null;
      while ((liMatch = liPattern.exec(inner)) !== null) {
        const text = inlineHtmlToMarkdown(liMatch[1]);
        if (text) items.push(`- ${text}`);
      }
      if (items.length > 0) blocks.push(items.join('\n'));
    } else if (tag === 'ol') {
      const items: string[] = [];
      const liPattern = /<li[^>]*>([\s\S]*?)<\/li>/gi;
      let liMatch: RegExpExecArray | null;
      let index = 1;
      while ((liMatch = liPattern.exec(inner)) !== null) {
        const text = inlineHtmlToMarkdown(liMatch[1]);
        if (text) {
          items.push(`${index}. ${text}`);
          index += 1;
        }
      }
      if (items.length > 0) blocks.push(items.join('\n'));
    } else {
      const text = inlineHtmlToMarkdown(inner);
      if (text) blocks.push(text);
    }
  }

  if (!matched) {
    const fallback = inlineHtmlToMarkdown(html);
    if (fallback) blocks.push(fallback);
  }

  const trimmedTitle = (title ?? '').trim();
  if (trimmedTitle) {
    const firstBlock = (blocks[0] ?? '').toLowerCase();
    if (!firstBlock.startsWith(`# ${trimmedTitle.toLowerCase()}`)) {
      blocks.unshift(`# ${trimmedTitle}`);
    }
  }

  return `${blocks.join('\n\n').trim()}\n`;
}

export function sanitizeExportFilename(title: string, extension: '.md' | '.pdf'): string {
  const cleaned = (title || 'document')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${cleaned || 'document'}${extension}`;
}

export function downloadMarkdownFile(title: string, contentHtml: string): string {
  const markdown = htmlToMarkdown(contentHtml, title);
  const filename = sanitizeExportFilename(title, '.md');
  const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = window.document.createElement('a');
  link.href = url;
  link.download = filename;
  window.document.body.appendChild(link);
  link.click();
  window.document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}

/**
 * Triggers the browser's Print / Save as PDF dialog using @media print styles.
 * Avoids window.open() so it works cleanly inside embedded iframes.
 */
export function exportDocumentToPdf(title: string): void {
  const originalTitle = window.document.title;
  const pdfTitle = sanitizeExportFilename(title, '.pdf').replace(/\.pdf$/i, '');
  window.document.title = pdfTitle;

  const restoreTitle = () => {
    window.document.title = originalTitle;
    window.removeEventListener('afterprint', restoreTitle);
  };
  window.addEventListener('afterprint', restoreTitle);
  window.print();
  // Fallback restore in environments that don't fire afterprint reliably
  window.setTimeout(restoreTitle, 1500);
}
