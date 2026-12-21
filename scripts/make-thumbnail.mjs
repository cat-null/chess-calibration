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

// A faint chessboard motif, placed in the empty top-right corner rather than
// behind the chart: texture under data makes the lines harder to read and buys
// nothing. Only the dark squares are drawn.
let board = '';
const SQ = 44;
for (let r = 0; r < 4; r++) {
  for (let c = 0; c < 8; c++) {
    if ((r + c) % 2 === 0) continue;
    board += `<rect x="${884 + c * SQ}" y="${44 + r * SQ}" width="${SQ}" height="${SQ}" fill="${PREDICTED}" opacity="0.08"/>`;
  }
}

// The sigmoid the whole project is about, drawn small as a motif. Elo's own
// curve: sigma(ln10 * gap / 400) across a +/-600 point gap.
const curveW = 190, curveH = 74, curveX = 66, curveY = 212;
let sig = '';
for (let i = 0; i <= 60; i++) {
  const gap = -600 + (1200 * i) / 60;
  const p = 1 / (1 + Math.exp((-Math.log(10) * gap) / 400));
  sig += `${n2(curveX + (i / 60) * curveW)},${n2(curveY + curveH - p * curveH)} `;
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-labelledby="title desc">
<title id="title">Is my Chess.com rapid rating calibrated against me?</title>
<desc id="desc">A chess knight and queen beside a logistic curve, over a faint chessboard, with a chart comparing what my Chess.com rating predicted I would score against what I actually scored. On a locked test set of 29 games the model predicted ${(locked.predictedMeanScore * 100).toFixed(1)} percent and I scored ${(locked.actualMeanScore * 100).toFixed(1)} percent.</desc>
<rect width="${W}" height="${H}" fill="${PAPER}"/>
<rect x="0" y="0" width="14" height="${H}" fill="${PREDICTED}"/>
${board}

<g font-family="Segoe UI, system-ui, sans-serif">
<text x="66" y="104" font-size="52" font-weight="700" fill="${INK}">Is my chess rating</text>
<text x="66" y="162" font-size="52" font-weight="700" fill="${INK}">calibrated against me?</text>

<text x="300" y="266" font-size="78" fill="${PREDICTED}" opacity="0.92">&#9822;</text>
<text x="372" y="266" font-size="78" fill="${ACTUAL}" opacity="0.92">&#9819;</text>
<polyline fill="none" stroke="${ACTUAL}" stroke-width="4" points="${sig}"/>
<line x1="${curveX}" y1="${curveY + curveH}" x2="${curveX + curveW}" y2="${curveY + curveH}" stroke="${RULE}" stroke-width="2"/>
<text x="${curveX}" y="${curveY + curveH + 26}" font-size="19" fill="${SOFT}">P(win) = &#963;( ln10 &#215; gap / s )</text>

<text x="66" y="372" font-size="26" fill="${SOFT}">On 29 games the model never saw:</text>
<text x="66" y="444" font-size="60" font-weight="700" fill="${PREDICTED}">${(locked.predictedMeanScore * 100).toFixed(1)}%</text>
<text x="246" y="444" font-size="26" fill="${SOFT}">predicted</text>
<text x="66" y="518" font-size="60" font-weight="700" fill="${ACTUAL}">${(locked.actualMeanScore * 100).toFixed(1)}%</text>
<text x="246" y="518" font-size="26" fill="${SOFT}">actually scored</text>
<text x="66" y="582" font-size="30" font-weight="600" fill="${INK}">About calibrated &#8212; and Elo&#8217;s 400</text>
<text x="66" y="620" font-size="30" font-weight="600" fill="${INK}">fits me fine.</text>

<text x="${C.x}" y="${C.y - 58}" font-size="22" font-weight="600" fill="${PREDICTED}">&#9679;&#160; what the rating predicted</text>
<text x="${C.x}" y="${C.y - 24}" font-size="22" font-weight="600" fill="${ACTUAL}">&#9679;&#160; what I actually scored</text>
${chart}

<text x="66" y="676" font-size="20" fill="${SOFT}">Kyl Justin &#8220;Jiro&#8221; Perez &#183; Probability for AI, Fall 2026 &#183; 146 rated rapid games, one parameter, one locked test set</text>
</g>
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
