#!/usr/bin/env node
// Fetches Jiro's rapid games from the Chess.com Published-Data API, keeps the
// fields the model needs, and splits them into a training set and a locked
// test set (the newest 20% by date).
//
// This runs OUTSIDE app/ on purpose: the uploaded website can't use the
// network, so the data has to be frozen into .json files it imports.
//
// Usage: node scripts/fetch-games.mjs [username]
import {writeFileSync, mkdirSync} from 'node:fs';
import {join} from 'node:path';

const USER = (process.argv[2] ?? '9rayl1n3').toLowerCase();
const LOCKED_FRACTION = 0.2;

// Chess.com asks for a descriptive User-Agent so they can contact you.
const HEADERS = {
  'User-Agent': `pai-chess-calibration/1.0 (student project; chess.com/member/${USER})`,
  Accept: 'application/json',
};

// How Chess.com labels the outcome, from the point of view of one player.
const DRAW_RESULTS = new Set([
  'agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient',
]);

async function getJson(url) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const response = await fetch(url, {headers: HEADERS});
    if (response.ok) return response.json();
    if (response.status === 429 && attempt < 3) {
      await new Promise(r => setTimeout(r, 2000 * attempt));
      continue;
    }
    throw new Error(`${response.status} ${response.statusText} for ${url}`);
  }
}

/** 1 for a win, 0.5 for a draw, 0 for a loss — or null if we can't tell. */
function scoreOf(result) {
  if (result === 'win') return 1;
  if (DRAW_RESULTS.has(result)) return 0.5;
  return 0;
}

const {archives} = await getJson(`https://api.chess.com/pub/player/${USER}/games/archives`);
console.log(`${archives.length} monthly archives to read`);

const games = [];
let seenRapid = 0;
for (const url of archives) {
  const {games: monthly} = await getJson(url);
  for (const game of monthly ?? []) {
    if (game.time_class !== 'rapid') continue;
    if (game.rules !== 'chess') continue; // skip variants: different rating pool
    seenRapid++;
    if (game.rated !== true) continue; // unrated games don't move the rating
    const iAmWhite = game.white.username.toLowerCase() === USER;
    const me = iAmWhite ? game.white : game.black;
    const opponent = iAmWhite ? game.black : game.white;
    if (typeof me.rating !== 'number' || typeof opponent.rating !== 'number') continue;
    const result = scoreOf(me.result);
    if (result === null) continue;
    games.push({
      // Seconds since 1970, from the API. Used only to order and split.
      t: game.end_time,
      date: new Date(game.end_time * 1000).toISOString().slice(0, 10),
      white: iAmWhite,
      my: me.rating,
      opp: opponent.rating,
      // 1 = I won, 0.5 = draw, 0 = I lost.
      r: result,
      eco: game.eco ? game.eco.split('/').pop() : null,
    });
  }
  process.stdout.write('.');
}
process.stdout.write('\n');

// Oldest first, so the newest games are at the end.
games.sort((a, b) => a.t - b.t);

const lockedCount = Math.max(1, Math.round(games.length * LOCKED_FRACTION));
const splitAt = games.length - lockedCount;
const train = games.slice(0, splitAt);
const locked = games.slice(splitAt);

mkdirSync('data', {recursive: true});
writeFileSync(join('data', 'games-rapid.json'), JSON.stringify(games, null, 0));
writeFileSync(join('app', 'games-train.json'), JSON.stringify(train, null, 0));
writeFileSync(join('app', 'games-locked.json'), JSON.stringify(locked, null, 0));

// Counts only. Nothing here says how the games turned out, so running this
// does not spoil the guess in GUESS.md.
console.log(`rapid games seen:      ${seenRapid}`);
console.log(`rated, standard chess: ${games.length}`);
console.log(`  training set:        ${train.length}  (${train[0]?.date} to ${train.at(-1)?.date})`);
console.log(`  locked test set:     ${locked.length}  (${locked[0]?.date} to ${locked.at(-1)?.date})`);
