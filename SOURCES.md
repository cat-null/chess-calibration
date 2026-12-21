# Sources

| Data | Where it came from | License |
| --- | --- | --- |
| `app/games-train.json`, `app/games-locked.json`, `data/games-rapid.json` | [Chess.com Published-Data API](https://www.chess.com/news/view/published-data-api) — rated standard **rapid** games of the account [`9rayl1n3`](https://www.chess.com/member/9rayl1n3), read from the monthly archives at `https://api.chess.com/pub/player/9rayl1n3/games/{YYYY}/{MM}`. Fetched 21 December 2026 by `scripts/fetch-games.mjs`. | Chess.com's public API serves publicly available data and is free to use under their [Terms of Service](https://www.chess.com/legal/user-agreement). These are my own games. |
| Current rating cross-check | `https://api.chess.com/pub/player/9rayl1n3/stats` — used once, to establish that the archive's `rating` field is the rating *after* a game rather than before it. | As above. |

## What was done to the data

The archive records each player's rating **after** the game. Used as-is, the
rating gap partly restates the result. The ratings as they stood *before* each
game were therefore reconstructed:

- **Mine** is the rating recorded for my previous game. Exact, because every
  rated rapid game is in the list, so consecutive entries really are consecutive
  for the rapid rating.
- **My opponent's** is their recorded rating plus whatever I gained in that game.
  This assumes their rating moved by as much as mine did. Glicko is not exactly
  zero-sum, so this is approximate.

The first game is dropped: it has no predecessor, so its pre-game rating is
unknown. Variants and unrated games are excluded — they sit in a different
rating pool, or don't move the rating at all.

**Training games start at 2026-02-01.** The symmetric-change assumption only
holds when both players' ratings move by similar amounts. While the account was
new its rating deviation was high and its rating moved in large jumps — the
changes across the full history run from 1 to **167** points, median 11 — while
an established opponent moved only a few. Applying my change to them then invents
a rating they never had; at worst it pushed an opponent from 1143 to 1310 when
their true rating was nearer 1151. From February 2026 onward no game moves more
than 16 points, so that is where the training data begins. 41 games are dropped,
leaving 76.

The cutoff is by **date**, never by the size of the rating change. Change size is
correlated with the result — games with changes over 20 points scored 0.650
against 0.527 for small-change games — so filtering on it would quietly drop
upsets and bias the data towards looking calibrated. A date is independent of how
any game turned out.

The **locked test set is not filtered**, and was not altered when the cutoff was
introduced: all 29 of its games are from December 2026, where the largest change
is 16 points. Its contents were verified unchanged by hashing before and after.

No data was simulated or invented. Nothing on the site is made up.

## Software

React, Recharts, Vite, and esbuild, all installed from npm at the versions
pinned in `package-lock.json`. `tools/check.mjs` is the course's own checker,
copied from the starter bundle unchanged.
