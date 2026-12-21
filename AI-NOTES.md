# AI notes

How AI was used on this project, and what I decided myself. Kept so I can
answer the submission form honestly (see `AI-POLICY.md`).

**Tools used:** Claude (chat app) for planning, then Claude Code (CLI) for the
code, the data work and the drafting.

## Planning chat — Claude app, 21 December 2026

- Claude suggested three possible topics (my own chess games, Google Cloud
  outages as a Poisson process, a simulation). **I chose** my own Chess.com
  rapid games.
- **I decided**: rapid games only; draws count as half a win and half a loss;
  build both the website and the writeup; host it on GitHub too.
- Claude suggested locking the newest 20% of games as the test set, a logistic
  model with Elo's 400 as the parameter to fit, and pointed out that Chess.com
  uses Glicko rather than Elo.
- Claude wrote `PROJECT-BRIEF.md` and the empty `GUESS.md` template. **I wrote
  the guess.**

## Build session — Claude Code, 21 December 2026

### What I decided
- **My guess**, before any game result was fetched: that I score *less* than the
  rating gap predicts (70% sure), and that the best-fitting parameter is *bigger*
  than 400 (60% sure). I added the optional favourite/underdog guess —
  "calibrated" both ways — a little later, still before any model had been fitted
  or any result computed. `GUESS.md` records that timing.
- **The model**: one parameter only (just `s`), chosen over a two-parameter
  version with a White/Black term and over reporting the colour split separately.
- **The calibration bins**: five bins holding equal numbers of games, chosen over
  wide fixed bands and over even 200-point steps, because 147 games is too few for
  the sparse bins those would leave.
- **How to repair the opponent's rating**: assume their rating moved by as much as
  mine, rather than fetching every opponent's history for exact figures. I took
  the approximation knowingly, to fit the deadline.
- **The headline**: "about calibrated, and Elo's 400 fits me fine", chosen over
  leading with the small lean towards being underrated, and over leading with the
  uncertainty itself.
- **The repo name**, after asking Claude to argue it: `chess-calibration` rather
  than `chess-rating-calibration`, because the planned later features add more
  factors beside the rating gap, so "rating" is the part that would date.

### What Claude did
- Wrote `scripts/fetch-games.mjs`, `scripts/uncertainty.mjs`, `app/model.ts`,
  `app/App.tsx` and `app/app.css`, and set the repo up.
- Wrote `GUESS.md` from my answers, in my words, and this file and `SOURCES.md`
  from the decisions above.
- **Found the mistake that mattered.** My first results said a 25-point rating gap
  swung my score from 0.115 to 0.892. Claude flagged that as impossible rather than
  reporting it, worked out that the archive's rating field is the rating *after*
  the game, and confirmed it against the API's stats endpoint. It then proposed the
  reconstruction that fixed it. I would have shipped the broken version.
- Pointed out, before I saw any result, that my rating climbed 1165 → 1740 over
  the period and that improving players are systematically underrated — which is
  the opposite of what I had guessed, and is the likeliest explanation for the
  small lean that remained.
- Computed the bootstrap intervals that show my guess about `s` was effectively a
  coin flip rather than wrong.

### What is still mine to finish
- Rewriting the interpretation in the writeup in my own words.
- Recording the video narration.
