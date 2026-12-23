import test from 'node:test';
import assert from 'node:assert/strict';
import { htmlToMarkdown, sanitizeExportFilename } from './export';

test('htmlToMarkdown converts headings, emphasis, lists, and entities cleanly', () => {
  const html = [
    '<h1>Roadmap</h1>',
    '<p>Focus on <strong>speed</strong> and <em>clarity</em> &amp; trust.</p>',
    '<h2>Milestones</h2>',
    '<ul><li>First item</li><li>Second item</li></ul>',
    '<ol><li>Step one</li><li>Step two</li></ol>',
  ].join('');

  const md = htmlToMarkdown(html, 'Roadmap');
  assert.equal(
    md,
    [
      '# Roadmap',
      'Focus on **speed** and *clarity* & trust.',
      '## Milestones',
      '- First item\n- Second item',
      '1. Step one\n2. Step two',
    ].join('\n\n') + '\n'
  );
});

test('htmlToMarkdown prepends title heading when missing from body', () => {
  const md = htmlToMarkdown('<p>Just a paragraph.</p>', 'Quick Notes');
  assert.equal(md, '# Quick Notes\n\nJust a paragraph.\n');
});

test('sanitizeExportFilename produces safe lowercase kebab filenames', () => {
  assert.equal(sanitizeExportFilename('Q1 Product Brief & Notes!', '.md'), 'q1-product-brief-notes.md');
  assert.equal(sanitizeExportFilename('   ', '.pdf'), 'document.pdf');
});
