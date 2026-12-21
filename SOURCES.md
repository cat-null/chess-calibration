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
  zero-sum, so this is approximate — but the changes seen here are 1 to 13
  points, small next to the rating gaps being compared.

The first game is dropped: it has no predecessor, so its pre-game rating is
unknown. Variants and unrated games are excluded — they sit in a different
rating pool, or don't move the rating at all.

No data was simulated or invented. Nothing on the site is made up.

## Software

React, Recharts, Vite, and esbuild, all installed from npm at the versions
pinned in `package-lock.json`. `tools/check.mjs` is the course's own checker,
copied from the starter bundle unchanged.
