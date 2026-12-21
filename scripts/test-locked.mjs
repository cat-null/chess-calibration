#!/usr/bin/env node
// Opens the locked test set, once.
//
// The parameter s used here is the one fitted on the TRAINING set alone. That is
// the whole point: these 29 games never touched the fit, so the gap measured on
// them is an honest check rather than a restatement of it.
//
// Writes app/stats-locked.json for the page. Running it again would simply
// recompute the same numbers - the split is fixed in the data - but the course's
// rule is that the set is opened once, and this is that once.
//
// Usage: node scripts/test-locked.mjs
import {readFileSync, writeFileSync} from 'node:fs';
import {fitS, equalCountBins, averageGap, signedGap, expectedScore, ELO_S, gapOf} from '../app/model.ts';

const RESAMPLES = 2000;
const SEED = 20261221;

const train = JSON.parse(readFileSync('app/games-train.json', 'utf8'));
const locked = JSON.parse(readFileSync('app/games-locked.json', 'utf8'));

// Fitted on training only. Never refitted on the test set.
const fitted = fitS(train);

let state = SEED;
const random = () => (state = (state * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const mean = xs => xs.reduce((a, b) => a + b, 0) / xs.length;
const quantile = (xs, p) => {
  const sorted = [...xs].sort((a, b) => a - b);
  return sorted[Math.floor(p * (sorted.length - 1))];
};

const actual = mean(locked.map(g => g.r));
const predicted = mean(locked.map(g => expectedScore(gapOf(g), fitted)));
const predicted400 = mean(locked.map(g => expectedScore(gapOf(g), ELO_S)));

// Three bins, not five: 29 games split five ways would leave about six per bin,
// and a mean of six scores says almost nothing.
const BINS = 3;
const bins = equalCountBins(locked, BINS, fitted);

const diffs = [];
for (let i = 0; i < RESAMPLES; i++) {
  const sample = Array.from({length: locked.length}, () => locked[Math.floor(random() * locked.length)]);
  diffs.push(mean(sample.map(g => g.r)) - mean(sample.map(g => expectedScore(gapOf(g), fitted))));
}

const stats = {
  openedOn: '2026-12-21',
  lockedGames: locked.length,
  from: locked[0].date,
  to: locked[locked.length - 1].date,
  fittedSFromTraining: fitted,
  actualMeanScore: Number(actual.toFixed(4)),
  predictedMeanScore: Number(predicted.toFixed(4)),
  predictedMeanScoreElo: Number(predicted400.toFixed(4)),
  difference: Number((actual - predicted).toFixed(4)),
  differenceLow: Number(quantile(diffs, 0.025).toFixed(4)),
  differenceHigh: Number(quantile(diffs, 0.975).toFixed(4)),
  shareOfResamplesBelowZero: Number((diffs.filter(d => d < 0).length / RESAMPLES).toFixed(3)),
  bins: BINS,
  averageGap: Number(averageGap(bins).toFixed(4)),
  signedGap: Number(signedGap(bins).toFixed(4)),
  binRows: bins.map(b => ({
    label: b.label,
    n: b.n,
    meanGap: b.meanGap,
    predicted: Number(b.predicted.toFixed(4)),
    actual: Number(b.actual.toFixed(4)),
  })),
};

writeFileSync('app/stats-locked.json', JSON.stringify(stats, null, 2) + '\n');
console.log(stats);
