import test from 'node:test';
import assert from 'node:assert/strict';
import {
  countWords,
  extractPreviewSnippet,
  formatFileSize,
  formatRelativeTimestamp,
  markdownToSafeHtml,
  mergeDraftHtml,
  plainTextToSafeHtml,
  validateAttachmentFile,
  validateDocumentTitle,
  validateImportFile,
  validateShareEmail,
} from './markdown';

test('markdownToSafeHtml converts headings, bold, italic, and lists cleanly', () => {
  const input = [
    '# Project Title',
    '',
    'A paragraph with **bold text** and *italic text*.',
    '',
    '## Action Items',
    '- First bullet',
    '- Second **bold** bullet',
    '',
    '1. Step one',
    '2. Step two',
  ].join('\n');

  const html = markdownToSafeHtml(input);
  assert.equal(
    html,
    '<h1>Project Title</h1>' +
      '<p>A paragraph with <strong>bold text</strong> and <em>italic text</em>.</p>' +
      '<h2>Action Items</h2>' +
      '<ul><li>First bullet</li><li>Second <strong>bold</strong> bullet</li></ul>' +
      '<ol><li>Step one</li><li>Step two</li></ol>'
  );
});

test('markdownToSafeHtml escapes raw HTML to prevent XSS injection', () => {
  const input = '# <script>alert("xss")</script>\n\nHello <img src=x onerror=alert(1)>';
  const html = markdownToSafeHtml(input);
  assert.equal(html.includes('<script>'), false);
  assert.equal(html.includes('<img'), false);
  assert.ok(html.includes('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;'));
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
});

test('plainTextToSafeHtml preserves paragraph breaks and escapes HTML', () => {
  const html = plainTextToSafeHtml('Line 1\nLine 2\n\nSecond <block>');
  assert.equal(html, '<p>Line 1<br>Line 2</p><p>Second &lt;block&gt;</p>');
});

test('validateImportFile accepts .txt and .md under 2MB and cleans suggested title', () => {
  const md = validateImportFile({ name: 'product_roadmap-2026.md', size: 1024 });
  assert.equal(md.valid, true);
  assert.equal(md.extension, '.md');
  assert.equal(md.suggestedTitle, 'product roadmap 2026');

  const txt = validateImportFile({ name: 'Meeting Notes.TXT', size: 2 * 1024 * 1024 });
  assert.equal(txt.valid, true);
  assert.equal(txt.extension, '.txt');
  assert.equal(txt.suggestedTitle, 'Meeting Notes');
});

test('validateImportFile rejects unsupported extensions and oversized files', () => {
  const pdf = validateImportFile({ name: 'report.pdf', size: 512 });
  assert.equal(pdf.valid, false);
  assert.match(pdf.error || '', /\.pdf/i);

  const exe = validateImportFile({ name: 'installer.exe', size: 1024 });
  assert.equal(exe.valid, false);
  assert.match(exe.error || '', /\.exe/i);

  const big = validateImportFile({ name: 'notes.md', size: 2 * 1024 * 1024 + 1 });
  assert.equal(big.valid, false);
  assert.match(big.error || '', /2MB/i);
});

test('validateDocumentTitle rejects empty titles and trims valid titles', () => {
  assert.equal(validateDocumentTitle('   ').valid, false);
  const ok = validateDocumentTitle('  Design Spec  ');
  assert.equal(ok.valid, true);
  assert.equal(ok.trimmed, 'Design Spec');
});

test('validateShareEmail validates format, owner collision, and duplicates', () => {
  assert.equal(validateShareEmail('', 'alice@ajaia.test', []).valid, false);
  assert.equal(validateShareEmail('not-an-email', 'alice@ajaia.test', []).valid, false);
  assert.equal(validateShareEmail('Alice@ajaia.test', 'alice@ajaia.test', []).valid, false);
  assert.equal(
    validateShareEmail('bob@ajaia.test', 'alice@ajaia.test', ['bob@ajaia.test']).valid,
    false
  );
  const valid = validateShareEmail('  Charlie@ajaia.test ', 'alice@ajaia.test', ['bob@ajaia.test']);
  assert.equal(valid.valid, true);
  assert.equal(valid.normalized, 'charlie@ajaia.test');
});

test('extractPreviewSnippet and countWords produce accurate text output', () => {
  const html = '<h1>Hello World</h1><p>This is a &amp; test document.</p>';
  assert.equal(extractPreviewSnippet(html, 50), 'Hello World This is a & test document.');
  assert.equal(extractPreviewSnippet(html, 50, 'Hello World'), 'This is a & test document.');
  assert.equal(countWords(html), 8);
  assert.equal(extractPreviewSnippet('<p><br></p>'), 'Empty document — click to start writing.');
});

test('formatRelativeTimestamp returns crisp relative labels', () => {
  const now = Date.parse('2026-12-23T12:00:00Z');
  assert.equal(formatRelativeTimestamp('2026-12-23T11:59:40Z', now), 'Just now');
  assert.equal(formatRelativeTimestamp('2026-12-23T11:45:00Z', now), '15m ago');
  assert.equal(formatRelativeTimestamp('2026-12-23T09:00:00Z', now), '3h ago');
  assert.equal(formatRelativeTimestamp('2026-12-22T10:00:00Z', now), 'Yesterday');
});

test('validateAttachmentFile accepts supported formats up to 1MB and rejects invalid files', () => {
  assert.equal(validateAttachmentFile({ name: 'spec.pdf', size: 2048 }).valid, true);
  assert.equal(validateAttachmentFile({ name: 'diagram.PNG', size: 1024 * 1024 }).valid, true);
  assert.equal(validateAttachmentFile({ name: 'notes.docx', size: 4096 }).valid, true);

  const exe = validateAttachmentFile({ name: 'setup.exe', size: 1024 });
  assert.equal(exe.valid, false);
  assert.match(exe.error || '', /\.exe/i);

  const empty = validateAttachmentFile({ name: 'blank.txt', size: 0 });
  assert.equal(empty.valid, false);
  assert.match(empty.error || '', /empty/i);

  const big = validateAttachmentFile({ name: 'large.pdf', size: 1024 * 1024 + 1 });
  assert.equal(big.valid, false);
  assert.match(big.error || '', /1MB/i);
});

test('formatFileSize formats bytes, KB, and MB cleanly', () => {
  assert.equal(formatFileSize(500), '500 B');
  assert.equal(formatFileSize(2048), '2 KB');
  assert.equal(formatFileSize(1536), '1.5 KB');
  assert.equal(formatFileSize(1024 * 1024), '1 MB');
});

test('mergeDraftHtml appends cleanly and replaces or fills empty drafts', () => {
  assert.equal(
    mergeDraftHtml('<p><br></p>', '<h1>Imported</h1>', 'append'),
    '<h1>Imported</h1>'
  );
  assert.equal(
    mergeDraftHtml('<p>Existing</p>', '<p>Imported</p>', 'append'),
    '<p>Existing</p><p><br></p><p>Imported</p>'
  );
  assert.equal(
    mergeDraftHtml('<p>Old</p>', '<p>New</p>', 'replace'),
    '<p>New</p>'
  );
});
