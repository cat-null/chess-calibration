#!/usr/bin/env node
// Draws the two figures the writeup refers to, as standalone SVG.
//
// Written by hand rather than with a charting library on purpose: the figures
// need to work inside a PDF with no JavaScript, and the page already draws its
// own interactive versions with Recharts. Hand-rolled SVG also means no browser
// and no extra dependency, which matters on a deadline.
//
// Reads the TRAINING set only; the locked test figures are quoted as numbers in
// the writeup rather than charted, because three bins of ten games is not a
// chart worth drawing.
//
// Usage: node scripts/make-figures.mjs
import {readFileSync, writeFileSync} from 'node:fs';
import {fitS, totalScore, equalCountBins, expectedScore, ELO_S, gapOf} from '../app/model.ts';

const train = JSON.parse(readFileSync('app/games-train.json', 'utf8'));
const stats = JSON.parse(readFileSync('app/stats-uncertainty.json', 'utf8'));

const INK = '#16202c';
const SOFT = '#41505f';
const RULE = '#c9d1d9';
const PREDICTED = '#1f5fa8';
const ACTUAL = '#a8431f';
const ELO = '#6b6256';
const BAND = '#e8eef5';

const W = 720;
const H = 430;
const PAD = {top: 28, right: 26, bottom: 62, left: 76};
const plot = {w: W - PAD.left - PAD.right, h: H - PAD.top - PAD.bottom};

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const n2 = x => Math.round(x * 100) / 100;

/** Wraps the body in an SVG with a title and description for screen readers. */
function svg(title, desc, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-labelledby="t d">
  <title id="t">${esc(title)}</title>
  <desc id="d">${esc(desc)}</desc>
  <style>
    text { font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; fill: ${INK}; }
    .ax { font-size: 15px; fill: ${SOFT}; }
    .lbl { font-size: 16px; fill: ${INK}; }
    .key { font-size: 15px; }
    .note { font-size: 14px; fill: ${SOFT}; }
  </style>
  <rect width="${W}" height="${H}" fill="#ffffff"/>
${body}
</svg>
`;
}

function axes({xTicks, yTicks, xLabel, yLabel, fmtX, fmtY}) {
  let out = '';
  for (const {v, x} of xTicks) {
    out += `  <line x1="${n2(x)}" y1="${PAD.top}" x2="${n2(x)}" y2="${PAD.top + plot.h}" stroke="${RULE}" stroke-dasharray="3 3"/>\n`;
    out += `  <text class="ax" x="${n2(x)}" y="${PAD.top + plot.h + 22}" text-anchor="middle">${esc(fmtX(v))}</text>\n`;
  }
  for (const {v, y} of yTicks) {
    out += `  <line x1="${PAD.left}" y1="${n2(y)}" x2="${PAD.left + plot.w}" y2="${n2(y)}" stroke="${RULE}" stroke-dasharray="3 3"/>\n`;
    out += `  <text class="ax" x="${PAD.left - 12}" y="${n2(y) + 5}" text-anchor="end">${esc(fmtY(v))}</text>\n`;
  }
  out += `  <line x1="${PAD.left}" y1="${PAD.top + plot.h}" x2="${PAD.left + plot.w}" y2="${PAD.top + plot.h}" stroke="${SOFT}" stroke-width="1.5"/>\n`;
  out += `  <line x1="${PAD.left}" y1="${PAD.top}" x2="${PAD.left}" y2="${PAD.top + plot.h}" stroke="${SOFT}" stroke-width="1.5"/>\n`;
  out += `  <text class="lbl" x="${PAD.left + plot.w / 2}" y="${H - 16}" text-anchor="middle">${esc(xLabel)}</text>\n`;
  out += `  <text class="lbl" transform="translate(20 ${PAD.top + plot.h / 2}) rotate(-90)" text-anchor="middle">${esc(yLabel)}</text>\n`;
  return out;
}

// ---------------------------------------------------------------- Figure 1
{
  const lo = 100;
  const hi = 1200; // beyond this the curve is flat and the detail is lost
  const points = [];
  for (let s = lo; s <= hi; s += 5) points.push({s, score: totalScore(train, s)});
  const fitted = fitS(train);

  const yMin = Math.min(...points.map(p => p.score));
  const yMax = Math.max(...points.map(p => p.score));
  const pad = (yMax - yMin) * 0.12;
  const y0 = yMin - pad;
  const y1 = yMax + pad;

  const X = s => PAD.left + ((s - lo) / (hi - lo)) * plot.w;
  const Y = v => PAD.top + plot.h - ((v - y0) / (y1 - y0)) * plot.h;

  const xTicks = [200, 400, 600, 800, 1000, 1200].map(v => ({v, x: X(v)}));
  const yTicks = [];
  const step = (y1 - y0) / 5;
  for (let i = 0; i <= 5; i++) {
    const v = y0 + step * i;
    yTicks.push({v, y: Y(v)});
  }

  let body = '';
  // The bootstrap interval, drawn first so the curve sits on top of it.
  body += `  <rect x="${n2(X(stats.fittedSLow))}" y="${PAD.top}" width="${n2(X(Math.min(stats.fittedSHigh, hi)) - X(stats.fittedSLow))}" height="${plot.h}" fill="${BAND}"/>\n`;
  body += axes({
    xTicks, yTicks,
    xLabel: 'parameter s  (how much a rating gap matters)',
    yLabel: 'score  (log₁₀ likelihood)',
    fmtX: v => v,
    fmtY: v => v.toFixed(1),
  });
  body += `  <polyline fill="none" stroke="${PREDICTED}" stroke-width="3" points="${points.map(p => `${n2(X(p.s))},${n2(Y(p.score))}`).join(' ')}"/>\n`;
  // Elo's 400 and the best fit.
  body += `  <line x1="${n2(X(ELO_S))}" y1="${PAD.top}" x2="${n2(X(ELO_S))}" y2="${PAD.top + plot.h}" stroke="${ELO}" stroke-width="2" stroke-dasharray="6 4"/>\n`;
  body += `  <text class="key" x="${n2(X(ELO_S)) + 7}" y="${PAD.top + 16}" fill="${ELO}">Elo&#8217;s 400</text>\n`;
  body += `  <line x1="${n2(X(fitted))}" y1="${PAD.top}" x2="${n2(X(fitted))}" y2="${PAD.top + plot.h}" stroke="${ACTUAL}" stroke-width="2"/>\n`;
  body += `  <circle cx="${n2(X(fitted))}" cy="${n2(Y(totalScore(train, fitted)))}" r="6" fill="${ACTUAL}"/>\n`;
  body += `  <text class="key" x="${n2(X(fitted)) - 7}" y="${PAD.top + 16}" fill="${ACTUAL}" text-anchor="end">best fit ${fitted}</text>\n`;
  body += `  <text class="note" x="${PAD.left + 6}" y="${PAD.top + plot.h - 10}">shaded: where s lands in 95% of resamples (${stats.fittedSLow}–${stats.fittedSHigh})</text>\n`;

  writeFileSync('writeup/figure-1-score-curve.svg', svg(
    `Score against the parameter s, peaking at ${fitted}`,
    `The score rises to a shallow peak at s = ${fitted} and falls away slowly. Elo's 400 is marked with a dashed line and sits inside the shaded 95% resampling interval of ${stats.fittedSLow} to ${stats.fittedSHigh}, so these ${train.length} games do not pin the value down.`,
    body,
  ));
  console.log(`figure 1: peak at s=${fitted}, score range ${yMin.toFixed(2)} to ${yMax.toFixed(2)}`);
}

// ---------------------------------------------------------------- Figure 2
{
  const bins = equalCountBins(train, 5, ELO_S);
  const gaps = bins.map(b => b.meanGap);
  const lo = Math.min(...gaps) - 25;
  const hi = Math.max(...gaps) + 25;

  const X = g => PAD.left + ((g - lo) / (hi - lo)) * plot.w;
  const Y = v => PAD.top + plot.h - v * plot.h;

  const xTicks = [-100, -50, 0, 50, 100].filter(v => v >= lo && v <= hi).map(v => ({v, x: X(v)}));
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map(v => ({v, y: Y(v)}));

  let body = axes({
    xTicks, yTicks,
    xLabel: 'mean rating gap in the bin  (negative = I was the underdog)',
    yLabel: 'score  (1 = win, ½ = draw, 0 = loss)',
    fmtX: v => (v > 0 ? `+${v}` : `${v}`),
    fmtY: v => v.toFixed(2),
  });

  // Each bin's actual score carries roughly this much scatter from its size
  // alone, so the bars say how much of the gap between the lines is just noise.
  for (const b of bins) {
    const se = Math.sqrt(0.25 / b.n);
    const top = Y(Math.min(1, b.actual + se));
    const bot = Y(Math.max(0, b.actual - se));
    const x = X(b.meanGap);
    body += `  <line x1="${n2(x)}" y1="${n2(top)}" x2="${n2(x)}" y2="${n2(bot)}" stroke="${ACTUAL}" stroke-width="1.5" opacity="0.65"/>\n`;
    body += `  <line x1="${n2(x - 5)}" y1="${n2(top)}" x2="${n2(x + 5)}" y2="${n2(top)}" stroke="${ACTUAL}" stroke-width="1.5" opacity="0.65"/>\n`;
    body += `  <line x1="${n2(x - 5)}" y1="${n2(bot)}" x2="${n2(x + 5)}" y2="${n2(bot)}" stroke="${ACTUAL}" stroke-width="1.5" opacity="0.65"/>\n`;
  }

  const line = (key, colour) =>
    `  <polyline fill="none" stroke="${colour}" stroke-width="3" points="${bins.map(b => `${n2(X(b.meanGap))},${n2(Y(b[key]))}`).join(' ')}"/>\n` +
    bins.map(b => `  <circle cx="${n2(X(b.meanGap))}" cy="${n2(Y(b[key]))}" r="5.5" fill="${colour}"/>\n`).join('');

  body += line('predicted', PREDICTED);
  body += line('actual', ACTUAL);

  // Key, placed low-left where the data does not reach.
  const kx = PAD.left + 14;
  const ky = PAD.top + 18;
  body += `  <rect x="${kx - 8}" y="${ky - 14}" width="268" height="62" fill="#ffffff" fill-opacity="0.88" stroke="${RULE}"/>\n`;
  body += `  <line x1="${kx}" y1="${ky}" x2="${kx + 26}" y2="${ky}" stroke="${PREDICTED}" stroke-width="3"/>\n`;
  body += `  <text class="key" x="${kx + 34}" y="${ky + 5}">predicted by Elo&#8217;s s = 400</text>\n`;
  body += `  <line x1="${kx}" y1="${ky + 24}" x2="${kx + 26}" y2="${ky + 24}" stroke="${ACTUAL}" stroke-width="3"/>\n`;
  body += `  <text class="key" x="${kx + 34}" y="${ky + 29}">what I actually scored</text>\n`;
  body += `  <text class="note" x="${kx}" y="${ky + 48}">bars: scatter expected from each bin&#8217;s size alone</text>\n`;

  writeFileSync('writeup/figure-2-calibration.svg', svg(
    'Predicted against actual score by rating-gap bin',
    `Five bins of equal size. The predicted and actual lines track each other within the expected scatter in four of five bins. The exception is the leftmost bin, mean gap ${bins[0].meanGap}, where the actual score of ${bins[0].actual.toFixed(3)} sits below the predicted ${bins[0].predicted.toFixed(3)}.`,
    body,
  ));
  console.log(`figure 2: ${bins.length} bins, gaps ${gaps[0]} to ${gaps[gaps.length - 1]}`);
}
