INSERT OR IGNORE INTO users (email, name, initials, color, role) VALUES
  ('alice@ajaia.test', 'Alice Chen', 'AC', 'indigo', 'Product Lead'),
  ('bob@ajaia.test', 'Bob Rivera', 'BR', 'emerald', 'Staff Engineer'),
  ('charlie@ajaia.test', 'Charlie Kim', 'CK', 'amber', 'Design Director');

INSERT OR IGNORE INTO documents (id, title, content_html, font_family, owner_email, created_at, updated_at) VALUES
  ('doc-q1-product-brief', 'Q1 Collaborative Workspace Roadmap',
   '<h1>Q1 Collaborative Workspace Roadmap</h1><p>This brief outlines the core product milestones for <strong>Ajaia Docs</strong> this quarter. Our focus remains on speed, predictable autosave, and effortless team sharing.</p><h2>Core Priorities</h2><ul><li><strong>Instant document creation:</strong> Start writing in under a second with zero setup friction.</li><li><strong>Reliable formatting toolbar:</strong> Clean headings, emphasis styles, and structured lists that behave consistently.</li><li><strong>Markdown &amp; plain text import:</strong> Bring existing notes directly into the workspace with format validation.</li></ul><h2>Review Cadence</h2><ol><li>Engineering design review every Tuesday morning.</li><li>Shared stakeholder walkthrough with <em>Bob Rivera</em> and <em>Charlie Kim</em> on Thursdays.</li><li>Weekly polish pass focusing on keyboard accessibility and mobile responsiveness.</li></ol>',
   'sans', 'alice@ajaia.test', '2026-12-19T19:28:20.297Z', '2026-12-23T17:28:20.297Z');

INSERT OR IGNORE INTO documents (id, title, content_html, font_family, owner_email, created_at, updated_at) VALUES
  ('doc-launch-checklist', 'Editorial Style Guide & Launch Notes',
   '<h1>Editorial Style Guide</h1><p>A lightweight writing reference to keep internal product memos, release notes, and technical specifications crisp and easy to scan.</p><h2>Voice and Tone</h2><ul><li>Write in <strong>short, direct sentences</strong> that respect the reader&rsquo;s time.</li><li>Prefer concrete verbs over vague filler phrases.</li><li>Use <em>sentence case</em> for headings and interface controls.</li></ul><h2>Pre-Publish Checklist</h2><ol><li>Confirm the document title clearly reflects the main topic.</li><li>Verify shared permissions before circulating the link to collaborators.</li><li>Double-check that key action items and owners are clearly listed.</li></ol>',
   'sans', 'alice@ajaia.test', '2026-12-20T19:28:20.297Z', '2026-12-22T19:28:20.297Z');

INSERT OR IGNORE INTO shares (document_id, email, granted_at, granted_by) VALUES
  ('doc-q1-product-brief', 'bob@ajaia.test', '2026-12-22T19:28:20.297Z', 'alice@ajaia.test');
