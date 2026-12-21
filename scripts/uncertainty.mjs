#!/usr/bin/env node
// Measures how much the training games actually pin down, and writes the answer
// to app/stats-uncertainty.json for the page to cite.
//
// The page can't do this itself: a bootstrap re-fits s thousands of times, and
// each fit climbs a grid ~3000 points wide. That is fine in a script and far too
// slow in a browser. So it runs here, once, and the result ships as data.
//
// Reads the TRAINING set only. The locked test set stays sealed.
//
// Usage: node scripts/uncertainty.mjs
import {readFileSync, writeFileSync} from 'node:fs';
import {fitS, totalScore, equalCountBins, signedGap, expectedScore, ELO_S, gapOf} from '../app/model.ts';

const BINS = 5;
const RESAMPLES = 2000;
// A fixed seed, so re-running gives the same numbers and the figures in the
// writeup stay true.
const SEED = 20261221;

const train = JSON.parse(readFileSync('app/games-train.json', 'utf8'));
const n = train.length;

let state = SEED;
const random = () => (state = (state * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const mean = xs => xs.reduce((a, b) => a + b, 0) / xs.length;
const quantile = (xs, p) => {
  const sorted = [...xs].sort((a, b) => a - b);
  return sorted[Math.floor(p * (sorted.length - 1))];
};

const gaps = [];
const esses = [];
for (let i = 0; i < RESAMPLES; i++) {
  const sample = Array.from({length: n}, () => train[Math.floor(random() * n)]);
  gaps.push(signedGap(equalCountBins(sample, BINS, ELO_S)));
  esses.push(fitS(sample));
}

const fitted = fitS(train);
const actual = mean(train.map(g => g.r));
const predicted = mean(train.map(g => expectedScore(gapOf(g), ELO_S)));

const stats = {
  trainingGames: n,
  bins: BINS,
  resamples: RESAMPLES,
  seed: SEED,
  actualMeanScore: Number(actual.toFixed(4)),
  predictedMeanScore: Number(predicted.toFixed(4)),
  difference: Number((actual - predicted).toFixed(4)),
  // The widest a mean of n scores in [0,1] can scatter, used as a plain-language
  // yardstick rather than a precise interval.
  naiveStandardError: Number(Math.sqrt(0.25 / n).toFixed(4)),
  fittedS: fitted,
  fittedSLow: quantile(esses, 0.025),
  fittedSHigh: quantile(esses, 0.975),
  shareOfResamplesAbove400: Number((esses.filter(s => s > ELO_S).length / RESAMPLES).toFixed(3)),
  scoreGainOverElo: Number((totalScore(train, fitted) - totalScore(train, ELO_S)).toFixed(4)),
  signedGap: Number(signedGap(equalCountBins(train, BINS, ELO_S)).toFixed(4)),
  signedGapLow: Number(quantile(gaps, 0.025).toFixed(4)),
  signedGapHigh: Number(quantile(gaps, 0.975).toFixed(4)),
  shareOfResamplesBelowZero: Number((gaps.filter(g => g < 0).length / RESAMPLES).toFixed(3)),
};

writeFileSync('app/stats-uncertainty.json', JSON.stringify(stats, null, 2) + '\n');
console.log(stats);
