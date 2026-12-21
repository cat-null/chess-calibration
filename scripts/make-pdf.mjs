#!/usr/bin/env node
// Renders writeup/WRITEUP.md to a print-ready HTML page, then to PDF.
//
// WRITEUP.md stays the single source of truth, so the Markdown is converted
// here rather than the page being maintained by hand.
//
// The PDF is produced by Microsoft Edge in headless mode, reached through WSL
// interop. That avoids installing a toolchain: pandoc needs a LaTeX stack, and
// a second browser would be a few hundred megabytes for one file. It also keeps
// package.json untouched, which the course's rules require.
//
// The figures are inlined as SVG rather than linked, so the HTML is one
// self-contained file and the browser has nothing to resolve from disk.
//
// Usage: node scripts/make-pdf.mjs
import {readFileSync, writeFileSync, existsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';

const EDGE = '/mnt/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const SRC = 'writeup/WRITEUP.md';
const HTML = 'writeup/writeup.html';
const PDF = 'writeup/writeup.pdf';

const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Inline formatting: code, bold, italic, images, links, autolinks. */
function inline(text, dir) {
  let out = esc(text);
  out = out.replace(/`([^`]+)`/g, (_, c) => `<code>${c}</code>`);
  out = out.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_, alt, src) => {
    const file = `${dir}/${src}`;
    if (!existsSync(file)) throw new Error(`figure not found: ${file}`);
    // Strip the standalone file's XML header; keep the <svg> element itself.
    const svg = readFileSync(file, 'utf8')
      .replace(/<\?xml[^>]*\?>/, '')
      .replace(/<svg /, `<svg role="img" aria-label="${alt.replace(/"/g, '&quot;')}" `);
    return `<figure>${svg}</figure>`;
  });
  out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, t, href) => `<a href="${href}">${t}</a>`);
  out = out.replace(/&lt;(https?:\/\/[^\s&]+)&gt;/g, (_, href) => `<a href="${href}">${href}</a>`);
  // Non-greedy, and not [^*]: bold often contains italics (**Figure 1 ... *s*.**),
  // which a negated-asterisk class cannot span. Bold runs first so its markers
  // are consumed before the italic pass sees them.
  out = out.replace(/\*\*([\s\S]+?)\*\*/g, (_, b) => `<strong>${b}</strong>`);
  out = out.replace(/\*([^*]+?)\*/g, (_, i) => `<em>${i}</em>`);
  return out;
}

function toHtml(md, dir) {
  // HTML comments are dropped before anything else, so a draft can be parked in
  // the Markdown without reaching the page.
  md = md.replace(/<!--[\s\S]*?-->/g, '');
  // Block structure is resolved FIRST and inline formatting applied to whole
  // paragraphs afterwards. Doing it the other way round breaks any emphasis that
  // happens to wrap across a source line, and leaves the asterisks visible.
  const out = [];
  let para = [];      // lines of the paragraph being gathered
  let items = [];     // list items being gathered, newest last
  let figures = 0;    // block images open in the current run

  const flushPara = () => {
    if (!para.length) return;
    out.push(`<p>${inline(para.join(' '), dir)}</p>`);
    para = [];
  };
  const flushList = () => {
    if (!items.length) return;
    out.push('<ul>');
    for (const item of items) out.push(`<li>${inline(item, dir)}</li>`);
    out.push('</ul>');
    items = [];
  };
  // Consecutive block images are wrapped together so they print side by side,
  // which costs one band of height instead of two. At half width each figure is
  // still legible, and that is the difference between two pages and three.
  const flushFigures = () => { if (figures) { out.push('</div>'); figures = 0; } };
  const flushAll = () => { flushPara(); flushList(); flushFigures(); };

  for (const raw of md.split('\n')) {
    const line = raw.trim();

    if (/^!\[[^\]]*\]\([^)]+\)$/.test(line)) {
      flushPara(); flushList();
      if (!figures) out.push('<div class="figures">');
      figures++;
      out.push(inline(line, dir));
      continue;
    }
    if (line !== '') flushFigures();

    if (line === '') { flushPara(); flushList(); continue; }

    if (/^#{1,6}\s/.test(line)) {
      flushAll();
      const level = line.match(/^#+/)[0].length;
      out.push(`<h${level}>${inline(line.replace(/^#+\s/, ''), dir)}</h${level}>`);
      continue;
    }
    if (/^>\s?/.test(line)) {
      flushAll();
      out.push(`<blockquote>${inline(line.replace(/^>\s?/, ''), dir)}</blockquote>`);
      continue;
    }
    if (/^[-*]\s/.test(line)) {
      flushPara();
      items.push(line.replace(/^[-*]\s/, ''));
      continue;
    }
    if (items.length) {
      // A wrapped continuation of the current bullet.
      items[items.length - 1] += ' ' + line;
      continue;
    }
    para.push(line);
  }
  flushAll();
  return out.join('\n');
}

const md = readFileSync(SRC, 'utf8');
const body = toHtml(md, 'writeup');

const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Is my Chess.com rapid rating calibrated against me?</title>
<style>
  @page { size: A4; margin: 14mm 15mm; }
  html { font-size: 11pt; }
  body {
    font-family: "Segoe UI", system-ui, -apple-system, Roboto, sans-serif;
    color: #16202c; line-height: 1.34; margin: 0;
  }
  h1 { font-size: 15pt; margin: 0 0 1pt; line-height: 1.15; }
  h1 + p { margin: 0 0 5pt; color: #41505f; font-size: 10pt; }
  h2 { font-size: 11.5pt; margin: 7pt 0 2pt; border-bottom: 0.6pt solid #c9d1d9; padding-bottom: 1pt; }
  p, li { font-size: 11pt; margin: 0 0 3pt; orphans: 2; widows: 2; }
  ul { margin: 0 0 3pt; padding-left: 15pt; }
  li { margin-bottom: 1pt; }
  blockquote {
    margin: 3pt 0; padding: 3pt 8pt; background: #eef1f4;
    border-left: 2.5pt solid #1f5fa8; font-size: 11pt;
  }
  code { font-family: Consolas, ui-monospace, monospace; font-size: 10pt; }
  a { color: #1f5fa8; }
  em { color: #41505f; }
  /* The two figures sit side by side: each is legible at half width and the
     pair then costs one band of height instead of two. */
  figure { margin: 0; break-inside: avoid; }
  figure svg { width: 100%; height: auto; display: block; }
  .figures { display: flex; gap: 8pt; margin: 4pt 0 2pt; break-inside: avoid; }
  .figures figure { flex: 1 1 0; min-width: 0; }
</style>
</head>
<body>
${body}
</body>
</html>
`;

writeFileSync(HTML, page);
console.log(`wrote ${HTML} (${(page.length / 1024).toFixed(0)} KB)`);

if (!existsSync(EDGE)) {
  console.log('Edge not found; HTML written but no PDF produced.');
  process.exit(0);
}

// Edge runs as a Windows process, so it needs Windows paths - and they must be
// ABSOLUTE. wslpath passes a relative path straight through, which leaves Edge
// resolving it against its own working directory and silently writing nothing.
const winPath = p => execFileSync('wslpath', ['-w', resolve(p)], {encoding: 'utf8'}).trim();
const fileUrl = 'file:///' + winPath(HTML).replace(/\\/g, '/').replace(/ /g, '%20');
execFileSync(EDGE, [
  '--headless=new',
  '--disable-gpu',
  '--no-sandbox',
  '--no-pdf-header-footer',
  // Its own profile, so this never collides with an Edge window already open.
  '--user-data-dir=C:\\Temp\\chess-calibration-pdf',
  `--print-to-pdf=${winPath(PDF)}`,
  fileUrl,
], {stdio: 'pipe', timeout: 120000});

if (!existsSync(PDF)) throw new Error('Edge produced no PDF');

// Page count, read straight out of the PDF.
const pdf = readFileSync(PDF, 'latin1');
const pages = (pdf.match(/\/Type\s*\/Page[^s]/g) || []).length;
console.log(`wrote ${PDF} (${(readFileSync(PDF).length / 1024).toFixed(0)} KB, ${pages} page${pages === 1 ? '' : 's'})`);
if (pages > 2) console.log(`WARNING: the course allows at most 2 pages.`);
