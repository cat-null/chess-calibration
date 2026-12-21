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
// WHY THE CUTOFF EXISTS
// ---------------------
// The symmetric-change assumption only holds when both players' rating
// deviations are similar. While this account was new its deviation was high, so
// its rating moved in big jumps - up to 167 points in a single game - while an
// established opponent moved only a few. Applying my change to them then invents
// a rating they never had: in the worst case here it pushed an opponent from
// 1143 to 1310, when their true rating was probably around 1151.
//
// The high-deviation era ends cleanly. From 2026-02 onward no game moves more
// than 16 points, so training games are taken from that date on.
//
// The cutoff is by DATE, deliberately, and not by the size of the rating change.
// Change size is correlated with the result - a surprising result moves the
// rating more, and games with changes over 20 points scored 0.650 against 0.527
// for small-change games - so dropping big-change games would quietly drop
// upsets and bias everything towards looking calibrated. A date is independent
// of how any game turned out.
//
// The locked test set is NOT filtered. Every one of its games is from December
// 2026, where the largest change is 16 points, so the assumption already holds
// there. Leaving it untouched also keeps the sealed set exactly as it was split.
//
// Usage: node scripts/fetch-games.mjs [username]
import {writeFileSync, mkdirSync} from 'node:fs';
import {join} from 'node:path';

const USER = (process.argv[2] ?? '9rayl1n3').toLowerCase();
const LOCKED_FRACTION = 0.2;

// Training games must start here. See WHY THE CUTOFF EXISTS below.
const TRAINING_FROM = '2026-02-01';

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

// The split itself is unchanged: the newest 20% by date, decided before any
// analysis. The cutoff is applied only to the training side, so the sealed set
// stays exactly the games it was always going to be.
const lockedCount = Math.max(1, Math.round(games.length * LOCKED_FRACTION));
const splitAt = games.length - lockedCount;
const locked = games.slice(splitAt);
const olderThanLocked = games.slice(0, splitAt);
const train = olderThanLocked.filter(game => game.date >= TRAINING_FROM);

mkdirSync('data', {recursive: true});
writeFileSync(join('data', 'games-rapid.json'), JSON.stringify(games, null, 2) + '\n');
writeFileSync(join('app', 'games-train.json'), JSON.stringify(train, null, 2) + '\n');
writeFileSync(join('app', 'games-locked.json'), JSON.stringify(locked, null, 2) + '\n');

// Counts only. Nothing here says how the games turned out.
console.log(`rapid games seen:        ${seenRapid}`);
console.log(`rated, standard chess:   ${raw.length}`);
console.log(`with pre-game ratings:   ${games.length}  (first game dropped: no predecessor)`);
console.log(`  training set:          ${train.length}  (${train[0]?.date} to ${train.at(-1)?.date})`);
console.log(`    dropped before ${TRAINING_FROM}: ${olderThanLocked.length - train.length}  (rating still provisional)`);
console.log(`  locked test set:       ${locked.length}  (${locked[0]?.date} to ${locked.at(-1)?.date})`);
