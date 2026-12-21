#!/usr/bin/env node
// Builds the 16:9 submission thumbnail: SVG for the artwork, then a PNG
// rasterised by Microsoft Edge through WSL interop (the same trick the PDF
// uses, so there is still no toolchain to install).
//
// The course needs at least 640x360; this renders at 1280x720 so it stays sharp
// where the showcase displays it larger.
//
// It carries one idea: the question, and a chart showing the answer. Everything
// is sized to survive being shown small, so the chart is a stripped-down version
// of the writeup's Figure 2 rather than the full thing.
//
// Usage: node scripts/make-thumbnail.mjs
import {readFileSync, writeFileSync, existsSync, unlinkSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';

const EDGE = '/mnt/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const SVG_OUT = 'thumbnail/thumbnail.svg';
const HTML_OUT = 'thumbnail/thumbnail.html';
const PNG_OUT = 'thumbnail/thumbnail.png';
const W = 1280;
const H = 720;

const {equalCountBins, ELO_S} = await import('../app/model.ts');
const train = JSON.parse(readFileSync('app/games-train.json', 'utf8'));
const locked = JSON.parse(readFileSync('app/stats-locked.json', 'utf8'));
const bins = equalCountBins(train, 5, ELO_S);

const INK = '#16202c';
const SOFT = '#4a5968';
const RULE = '#ced6de';
const PREDICTED = '#1f5fa8';
const ACTUAL = '#a8431f';
const PAPER = '#fbfbfa';

const n2 = x => Math.round(x * 100) / 100;

// ---- the chart, bottom right -------------------------------------------
const C = {x: 646, y: 332, w: 566, h: 268};
const gaps = bins.map(b => b.meanGap);
const gLo = Math.min(...gaps) - 20;
const gHi = Math.max(...gaps) + 20;
const X = g => C.x + ((g - gLo) / (gHi - gLo)) * C.w;
const Y = v => C.y + C.h - v * C.h;

let chart = '';
for (const v of [0, 0.25, 0.5, 0.75, 1]) {
  chart += `<line x1="${C.x}" y1="${n2(Y(v))}" x2="${C.x + C.w}" y2="${n2(Y(v))}" stroke="${RULE}" stroke-width="1.5"/>`;
  chart += `<text x="${C.x - 12}" y="${n2(Y(v)) + 7}" text-anchor="end" font-size="20" fill="${SOFT}">${v.toFixed(2)}</text>`;
}
const polyline = (key, colour) =>
  `<polyline fill="none" stroke="${colour}" stroke-width="5" stroke-linejoin="round" points="${bins.map(b => `${n2(X(b.meanGap))},${n2(Y(b[key]))}`).join(' ')}"/>` +
  bins.map(b => `<circle cx="${n2(X(b.meanGap))}" cy="${n2(Y(b[key]))}" r="8" fill="${colour}"/>`).join('');
chart += polyline('predicted', PREDICTED);
chart += polyline('actual', ACTUAL);
chart += `<text x="${C.x}" y="${C.y + C.h + 34}" font-size="21" fill="${SOFT}">underdog</text>`;
chart += `<text x="${C.x + C.w}" y="${C.y + C.h + 34}" text-anchor="end" font-size="21" fill="${SOFT}">favourite</text>`;
chart += `<text x="${C.x + C.w / 2}" y="${C.y + C.h + 34}" text-anchor="middle" font-size="21" fill="${SOFT}">rating gap</text>`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-labelledby="title desc">
<title id="title">Is my Chess.com rapid rating calibrated against me?</title>
<desc id="desc">A chart comparing what my Chess.com rating predicted I would score against what I actually scored, across five rating-gap bins. The two lines track each other closely. On a locked test set of 29 games the model predicted ${(locked.predictedMeanScore * 100).toFixed(1)} percent and I scored ${(locked.actualMeanScore * 100).toFixed(1)} percent.</desc>
<rect width="${W}" height="${H}" fill="${PAPER}"/>
<rect x="0" y="0" width="14" height="${H}" fill="${PREDICTED}"/>

<text x="66" y="118" font-family="Segoe UI, system-ui, sans-serif" font-size="54" font-weight="700" fill="${INK}">Is my chess rating</text>
<text x="66" y="180" font-family="Segoe UI, system-ui, sans-serif" font-size="54" font-weight="700" fill="${INK}">calibrated against me?</text>
<text x="66" y="232" font-family="Segoe UI, system-ui, sans-serif" font-size="25" fill="${SOFT}">When the rating gap says I should score 60%, do I actually score 60%?</text>

<text x="66" y="330" font-family="Segoe UI, system-ui, sans-serif" font-size="27" fill="${SOFT}">On 29 games the model never saw:</text>
<text x="66" y="404" font-family="Segoe UI, system-ui, sans-serif" font-size="62" font-weight="700" fill="${PREDICTED}">${(locked.predictedMeanScore * 100).toFixed(1)}%</text>
<text x="252" y="404" font-family="Segoe UI, system-ui, sans-serif" font-size="27" fill="${SOFT}">predicted</text>
<text x="66" y="482" font-family="Segoe UI, system-ui, sans-serif" font-size="62" font-weight="700" fill="${ACTUAL}">${(locked.actualMeanScore * 100).toFixed(1)}%</text>
<text x="252" y="482" font-family="Segoe UI, system-ui, sans-serif" font-size="27" fill="${SOFT}">actually scored</text>
<text x="66" y="556" font-family="Segoe UI, system-ui, sans-serif" font-size="31" font-weight="600" fill="${INK}">About calibrated &#8212; and Elo&#8217;s 400</text>
<text x="66" y="594" font-family="Segoe UI, system-ui, sans-serif" font-size="31" font-weight="600" fill="${INK}">fits me fine.</text>

<g font-family="Segoe UI, system-ui, sans-serif">
<text x="${C.x}" y="${C.y - 58}" font-size="23" font-weight="600" fill="${PREDICTED}">&#9679;&#160; what the rating predicted</text>
<text x="${C.x}" y="${C.y - 24}" font-size="23" font-weight="600" fill="${ACTUAL}">&#9679;&#160; what I actually scored</text>
${chart}
</g>

<text x="66" y="672" font-family="Segoe UI, system-ui, sans-serif" font-size="21" fill="${SOFT}">Kyl Justin &#8220;Jiro&#8221; Perez &#183; Probability for AI, Fall 2026 &#183; 146 rated rapid games, one parameter, one locked test set</text>
</svg>
`;

writeFileSync(SVG_OUT, svg);
console.log(`wrote ${SVG_OUT}`);

writeFileSync(HTML_OUT, `<!doctype html><meta charset="utf-8">
<style>html,body{margin:0;padding:0;background:${PAPER}}svg{display:block}</style>
${svg}`);

if (!existsSync(EDGE)) {
  console.log('Edge not found; SVG written but no PNG produced.');
  process.exit(0);
}
const winPath = p => execFileSync('wslpath', ['-w', resolve(p)], {encoding: 'utf8'}).trim();
const url = 'file:///' + winPath(HTML_OUT).replace(/\\/g, '/').replace(/ /g, '%20');
if (existsSync(PNG_OUT)) unlinkSync(PNG_OUT);
execFileSync(EDGE, [
  '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
  '--user-data-dir=C:\\Temp\\chess-calibration-pdf',
  `--window-size=${W},${H}`,
  `--screenshot=${winPath(PNG_OUT)}`,
  url,
], {stdio: 'pipe', timeout: 120000});

if (!existsSync(PNG_OUT)) throw new Error('Edge produced no PNG');
const png = readFileSync(PNG_OUT);
// PNG dimensions live in the IHDR chunk, bytes 16-24.
const width = png.readUInt32BE(16);
const height = png.readUInt32BE(20);
console.log(`wrote ${PNG_OUT}  ${width}x${height}  ${(png.length / 1024).toFixed(0)} KB`);
const ratio = width / height;
console.log(`  16:9? ${Math.abs(ratio - 16 / 9) < 0.01 ? 'yes' : `no (${ratio.toFixed(3)})`}`);
console.log(`  at least 640x360? ${width >= 640 && height >= 360 ? 'yes' : 'NO'}`);
console.log(`  under 5 MB? ${png.length < 5 * 1024 * 1024 ? 'yes' : 'NO'}`);
