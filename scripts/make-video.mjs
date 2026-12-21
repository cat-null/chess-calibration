#!/usr/bin/env node
// Records the 60-second submission video: a scripted walkthrough of the built
// site with subtitles burned in, written straight out as WebM (which the course
// accepts, so there is no ffmpeg step).
//
// Playwright is NOT a dependency of this project. The course forbids adding
// packages to package.json, and a video tool has no business in the manifest it
// reads, so install it outside the manifest:
//
//   npm install --no-save playwright
//   npx playwright install chromium
//   sudo npx playwright install-deps chromium   # WSL lacks Chromium's libs
//
// The site is served over http from a throwaway local server. file:// does not
// work: vite emits <script type="module">, and Chromium treats a module loaded
// from file:// as cross-origin and refuses it, leaving a blank page.
//
// Usage: npm run build && node scripts/make-video.mjs
import {existsSync, mkdirSync, renameSync, readdirSync, rmSync, statSync, readFileSync} from 'node:fs';
import {resolve, join, normalize} from 'node:path';
import {createServer} from 'node:http';
import {globSync} from 'node:fs';
import {homedir} from 'node:os';
import {spawnSync} from 'node:child_process';

const OUT_DIR = 'video';
const RAW_DIR = 'video/.raw';
const OUT = 'video/final.webm';
const W = 1280;
const H = 720;

if (!existsSync('dist/index.html')) {
  console.error('No dist/index.html. Run `npm run build` first.');
  process.exit(1);
}

let chromium;
try {
  ({chromium} = await import('playwright'));
} catch {
  console.error('playwright is not installed. See the header of this file.');
  process.exit(1);
}

// Each beat: what the subtitle says, where to scroll, how long to hold.
// Total hold time sets the video length, so keep the sum under 60 seconds.
const BEATS = [
  {ms: 4200, at: 'top',         text: 'A chess rating is a prediction.'},
  {ms: 4200, at: 'top',         text: 'When the gap says I should score 60%, do I actually score 60%?'},
  {ms: 4300, at: 'guess',       text: 'Before looking, I guessed I score LESS than predicted. 70% sure.'},
  {ms: 4300, at: 'model',       text: 'The model: one parameter, s — how much a rating gap matters.'},
  {ms: 4500, at: 'leak',        text: 'My first answer was spectacular, and wrong.'},
  {ms: 4500, at: 'leak',        text: '25 rating points seemed to swing my score from 0.115 to 0.892.'},
  {ms: 4700, at: 'leak',        text: 'Chess.com records ratings AFTER the game — winning had leaked in.'},
  {ms: 4300, at: 'curve',       text: 'Rebuilt properly: best fit s = 209, but 76 games cannot tell it from 400.'},
  {ms: 4300, at: 'calibration', text: 'Predicted and actual track each other across every rating gap.'},
  {ms: 4200, at: 'locked',      text: 'Then I opened a locked test set — 29 games the model never saw.'},
  {ms: 4500, at: 'locked',      text: 'Predicted 49.5%. I scored 48.3%. About calibrated — and I was wrong, pleasantly.'},
];
// Recording starts when the context is created and keeps going through
// teardown, so the finished file runs roughly this much longer than the beats.
// Measured at ~4.6s; budget 5s. The real duration is checked after recording.
const OVERHEAD_MS = 5000;
// The settle wait before the first beat is recorded too.
const SETTLE_MS = 800;
const total = BEATS.reduce((a, b) => a + b.ms, 0) + SETTLE_MS;
console.log(`scripted length: ${(total / 1000).toFixed(1)}s (limit 60s)`);
if (total + OVERHEAD_MS > 58000) {
  console.error('Too close to the 60s limit; trim the beats.');
  process.exit(1);
}

rmSync(RAW_DIR, {recursive: true, force: true});
mkdirSync(RAW_DIR, {recursive: true});

// A throwaway static server for dist/, on a random free port.
const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png',
};
const server = createServer((req, res) => {
  const rel = normalize(decodeURIComponent(req.url.split('?')[0])).replace(/^(\.\.[/\\])+/, '');
  const file = join(resolve('dist'), rel === '/' ? 'index.html' : rel);
  if (!file.startsWith(resolve('dist')) || !existsSync(file)) {
    res.writeHead(404).end('not found');
    return;
  }
  const ext = file.slice(file.lastIndexOf('.'));
  res.writeHead(200, {'Content-Type': TYPES[ext] ?? 'application/octet-stream'});
  res.end(readFileSync(file));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;
console.log(`serving dist/ at ${origin}`);

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: {width: W, height: H},
  recordVideo: {dir: RAW_DIR, size: {width: W, height: H}},
  deviceScaleFactor: 1,
});
const page = await context.newPage();
await page.goto(origin, {waitUntil: 'networkidle'});
await page.waitForSelector('h1', {timeout: 20000});
// Recharts animates its lines in; let that settle before recording anything.
await page.waitForTimeout(SETTLE_MS);

// Anchors are found by heading text, so the script survives the page being
// reworded as long as the sections keep their names.
await page.evaluate(() => {
  const find = t => [...document.querySelectorAll('h1, h2')]
    .find(h => h.textContent.toLowerCase().includes(t));
  window.__anchors = {
    top: document.querySelector('h1'),
    guess: find('what i guessed'),
    model: find('the model'),
    leak: find("what didn"),
    curve: find('which s fits'),
    calibration: find('predicted against actual'),
    locked: find('the locked test set'),
  };
  const bar = document.createElement('div');
  bar.id = '__subs';
  bar.setAttribute('style', [
    'position:fixed', 'left:0', 'right:0', 'bottom:0', 'z-index:9999',
    'background:rgba(22,32,44,0.94)', 'color:#fff',
    'font:600 27px/1.35 system-ui,-apple-system,Segoe UI,Roboto,sans-serif',
    'padding:20px 36px', 'text-align:center', 'min-height:38px',
    'text-wrap:balance',
  ].join(';'));
  document.body.appendChild(bar);
});

for (const beat of BEATS) {
  await page.evaluate(({at, text}) => {
    const el = window.__anchors[at];
    if (el) {
      const y = el.getBoundingClientRect().top + window.scrollY - 28;
      window.scrollTo({top: y, behavior: 'smooth'});
    }
    document.getElementById('__subs').textContent = text;
  }, beat);
  await page.waitForTimeout(beat.ms);
}

await context.close();
await browser.close();
await new Promise(r => server.close(r));

const raw = readdirSync(RAW_DIR).filter(f => f.endsWith('.webm'));
if (!raw.length) throw new Error('Playwright produced no video');
if (existsSync(OUT)) rmSync(OUT);
renameSync(resolve(RAW_DIR, raw[0]), resolve(OUT));
rmSync(RAW_DIR, {recursive: true, force: true});

const bytes = statSync(OUT).size;
console.log(`wrote ${OUT}  ${(bytes / 1024 / 1024).toFixed(1)} MB`);

// Measure the file rather than trusting the scripted total: the first cut came
// out at 59.0s from 54.4s of beats, which would have shipped against a hard
// 60s limit. Playwright bundles ffmpeg, so nothing extra is needed to check.
const ffmpeg = globSync(`${homedir()}/.cache/ms-playwright/ffmpeg-*/ffmpeg-linux`)[0];
if (!ffmpeg) {
  console.log('  duration: ffmpeg not found, could not verify');
} else {
  const probe = spawnSync(ffmpeg, ['-hide_banner', '-i', OUT], {encoding: 'utf8'});
  const m = (probe.stderr || '').match(/Duration: (\d+):(\d+):(\d+\.\d+)/);
  if (!m) {
    console.log('  duration: could not read it from the file');
  } else {
    const seconds = Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
    console.log(`  duration: ${seconds.toFixed(2)}s  (limit 60s)  -> ${seconds <= 60 ? 'OK' : 'OVER'}`);
    if (seconds > 60) process.exitCode = 1;
  }
}
console.log(`  250 MB or under? ${bytes < 250 * 1024 * 1024 ? 'yes' : 'NO'}`);
