// The probability model, and the arithmetic the page needs.
//
// The story: my chance of winning a rapid game depends only on the rating gap
// between me and my opponent. One parameter, s, sets how much a gap matters.
//
//   P(I win) = sigma( ln(10) * (myRating - oppRating) / s )
//
// With s = 400 this is exactly Elo's expected score: a 400-point gap means
// 10-to-1 odds. Fitting s to my own games asks whether 400 is right for me.
//
// Score means log10 likelihood, and higher is better. A draw counts as half a
// win and half a loss, so it contributes
//   0.5 * log10(p) + 0.5 * log10(1 - p).

/** One rated standard rapid game, as saved by scripts/fetch-games.mjs. */
export type Game = {
  /** End time, seconds since 1970. Used only to order and split the games. */
  t: number;
  /** End date as YYYY-MM-DD. */
  date: string;
  /** True when I had the white pieces. */
  white: boolean;
  /** My rating at the end of the game. */
  my: number;
  /** My opponent's rating. */
  opp: number;
  /** My result: 1 a win, 0.5 a draw, 0 a loss. */
  r: number;
  /** Opening code, kept for a later extension. Not used by the model. */
  eco: string | null;
};

/** The value Elo's standard formula uses. */
export const ELO_S = 400;

const LN10 = Math.log(10);

// Keeps log10 finite when a rating gap is large enough to saturate sigma.
const EPSILON = 1e-12;

/** The rating gap for a game, from my point of view. */
export function gapOf(game: Game): number {
  return game.my - game.opp;
}

/** My predicted score against a rating gap, under parameter s. */
export function expectedScore(gap: number, s: number): number {
  const p = 1 / (1 + Math.exp((-LN10 * gap) / s));
  return Math.min(1 - EPSILON, Math.max(EPSILON, p));
}

/**
 * Log10 likelihood of these games under parameter s. Higher is better.
 * A draw (r = 0.5) splits its weight between winning and losing.
 */
export function totalScore(games: Game[], s: number): number {
  let total = 0;
  for (const game of games) {
    const p = expectedScore(gapOf(game), s);
    total += game.r * Math.log10(p) + (1 - game.r) * Math.log10(1 - p);
  }
  return total;
}

/**
 * The s that makes these games most likely, found by climbing the score over a
 * grid one point wide. The grid is cheap here (a few thousand values over ~120
 * games) and cannot get stuck the way a step-by-step climb can.
 */
export function fitS(games: Game[], lo = 50, hi = 3000): number {
  let bestS = lo;
  let bestScore = -Infinity;
  for (let s = lo; s <= hi; s++) {
    const score = totalScore(games, s);
    if (score > bestScore) {
      bestScore = score;
      bestS = s;
    }
  }
  return bestS;
}

/** The score at each of `steps` values of s, for the score-versus-s chart. */
export function scoreCurve(games: Game[], lo = 100, hi = 2000, steps = 96): {s: number; score: number}[] {
  const points: {s: number; score: number}[] = [];
  for (let i = 0; i <= steps; i++) {
    const s = lo + ((hi - lo) * i) / steps;
    points.push({s: Math.round(s), score: totalScore(games, s)});
  }
  return points;
}

/** One rating-gap bin: what the model predicted there, and what actually happened. */
export type Bin = {
  /** Human-readable gap range, e.g. "-366 to -21". */
  label: string;
  /** How many games fell in this bin. */
  n: number;
  /** Mean rating gap of the games in the bin. */
  meanGap: number;
  /** Mean predicted score under the fitted s. */
  predicted: number;
  /** Mean score I actually got. */
  actual: number;
};

/**
 * Splits the games into k bins holding the same number of games, cut at rating-gap
 * quantiles rather than at round numbers.
 *
 * With 147 games, even 200-point bins would leave some holding only a handful, and
 * the average gap would then swing on those. Equal counts give every bin the same
 * weight. The cost is uneven, unround bin edges.
 */
export function equalCountBins(games: Game[], k: number, s: number): Bin[] {
  const sorted = [...games].sort((a, b) => gapOf(a) - gapOf(b));
  const bins: Bin[] = [];
  for (let i = 0; i < k; i++) {
    const from = Math.floor((sorted.length * i) / k);
    const to = Math.floor((sorted.length * (i + 1)) / k);
    const slice = sorted.slice(from, to);
    if (slice.length === 0) continue;
    const gaps = slice.map(gapOf);
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    bins.push({
      label: `${gaps[0]} to ${gaps[gaps.length - 1]}`,
      n: slice.length,
      meanGap: Math.round(mean(gaps)),
      predicted: mean(slice.map(g => expectedScore(gapOf(g), s))),
      actual: mean(slice.map(g => g.r)),
    });
  }
  return bins;
}

/**
 * The average gap: the course's one calibration number. It is the mean, over bins,
 * of how far the actual score sat from the predicted score. Zero means perfectly
 * calibrated. Scoring below prediction means the rating was overconfident about me.
 */
export function averageGap(bins: Bin[]): number {
  if (bins.length === 0) return 0;
  return bins.reduce((sum, bin) => sum + Math.abs(bin.actual - bin.predicted), 0) / bins.length;
}

/** The signed version: negative means I scored below what the model predicted. */
export function signedGap(bins: Bin[]): number {
  if (bins.length === 0) return 0;
  return bins.reduce((sum, bin) => sum + (bin.actual - bin.predicted), 0) / bins.length;
}
