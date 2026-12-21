#!/usr/bin/env node
// Fetches Jiro's rapid games from the Chess.com Published-Data API, reconstructs
// the ratings as they stood BEFORE each game, and splits the games into a
// training set and a locked test set (the newest 20% by date).
//
// This runs OUTSIDE app/ on purpose: the uploaded website can't use the network,
// so the data has to be frozen into .json files it imports.
//
// WHY THE RECONSTRUCTION EXISTS
// -----------------------------
// The archive's `rating` field is the player's rating AFTER the game, not before
// it. Confirmed against the /stats endpoint: the current rapid rating equals the
// last game's recorded rating even though that game was a loss, which could only
// be true of a post-game figure.
//
// Used as-is, that field makes the rating gap a restatement of the result: a win
// pushes my rating up and my opponent's down, so the gap widens in my favour
// after the fact. Measured on the raw field, games with a gap of -25..-1 scored
// 0.115 and games with a gap of +1..+25 scored 0.892 - an impossible jump for a
// 25-point rating difference, and pure leakage.
//
// The fix:
//   my pre-game rating  = the PREVIOUS game's post-game rating. Exact, because
//                         every rated rapid game is in this list, so consecutive
//                         entries really are consecutive for the rapid rating.
//                         (Unrated games and variants don't move it.)
//   opp pre-game rating = their post-game rating + whatever I gained. Glicko is
//                         not exactly zero-sum, so this is approximate when the
//                         two players' rating deviations differ - but the changes
//                         seen here are 1-13 points, which is small next to the
//                         rating gaps being compared.
//
// The first game is dropped: it has no predecessor, so its pre-game rating is
// unknown.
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

/** 1 for a win, 0.5 for a draw, 0 for a loss. */
function scoreOf(result) {
  if (result === 'win') return 1;
  if (DRAW_RESULTS.has(result)) return 0.5;
  return 0;
}

const {archives} = await getJson(`https://api.chess.com/pub/player/${USER}/games/archives`);
console.log(`${archives.length} monthly archives to read`);

const raw = [];
let seenRapid = 0;
for (const url of archives) {
  const {games: monthly} = await getJson(url);
  for (const game of monthly ?? []) {
    if (game.time_class !== 'rapid') continue;
    if (game.rules !== 'chess') continue; // variants sit in a different rating pool
    seenRapid++;
    if (game.rated !== true) continue; // unrated games don't move the rating
    const iAmWhite = game.white.username.toLowerCase() === USER;
    const me = iAmWhite ? game.white : game.black;
    const opponent = iAmWhite ? game.black : game.white;
    if (typeof me.rating !== 'number' || typeof opponent.rating !== 'number') continue;
    raw.push({
      t: game.end_time,
      date: new Date(game.end_time * 1000).toISOString().slice(0, 10),
      white: iAmWhite,
      myPost: me.rating,
      oppPost: opponent.rating,
      r: scoreOf(me.result),
      eco: game.eco ? game.eco.split('/').pop() : null,
    });
  }
  process.stdout.write('.');
}
process.stdout.write('\n');

// Oldest first, so each game's predecessor is the entry before it.
raw.sort((a, b) => a.t - b.t);

const games = [];
for (let i = 1; i < raw.length; i++) {
  const game = raw[i];
  const myPre = raw[i - 1].myPost;
  const delta = game.myPost - myPre; // what this game did to my rating
  games.push({
    t: game.t,
    date: game.date,
    white: game.white,
    // Ratings as they stood BEFORE the game. These are what the model uses.
    my: myPre,
    opp: game.oppPost + delta,
    // Kept so the reconstruction can be audited from the saved data alone.
    myPost: game.myPost,
    oppPost: game.oppPost,
    r: game.r,
    eco: game.eco,
  });
}

const lockedCount = Math.max(1, Math.round(games.length * LOCKED_FRACTION));
const splitAt = games.length - lockedCount;
const train = games.slice(0, splitAt);
const locked = games.slice(splitAt);

mkdirSync('data', {recursive: true});
writeFileSync(join('data', 'games-rapid.json'), JSON.stringify(games, null, 0));
writeFileSync(join('app', 'games-train.json'), JSON.stringify(train, null, 0));
writeFileSync(join('app', 'games-locked.json'), JSON.stringify(locked, null, 0));

// Counts only. Nothing here says how the games turned out.
console.log(`rapid games seen:        ${seenRapid}`);
console.log(`rated, standard chess:   ${raw.length}`);
console.log(`with pre-game ratings:   ${games.length}  (first game dropped: no predecessor)`);
console.log(`  training set:          ${train.length}  (${train[0]?.date} to ${train.at(-1)?.date})`);
console.log(`  locked test set:       ${locked.length}  (${locked[0]?.date} to ${locked.at(-1)?.date})`);
