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
- **Where the training data starts**: February 2026, after my rating settled,
  chosen over keeping all 117 games or cutting at January. Claude pointed out that
  the January cutoff returns s = 403 — almost exactly Elo's 400 — and that this was
  the *worst* reason to choose it, since picking a cutoff for the answer it gives is
  how results get invalidated. I took the February cutoff on the rating-deviation
  argument alone, and accepted dropping 41 games for it.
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
- **Caught its own error, too.** Claude first told me the rating changes ran "1 to
  13 points", which made the repair look safer than it was. It had truncated the
  list of values when printing it. When a pretty-printed data file showed a game
  with a 167-point change, it said so plainly, measured the real distribution, and
  worked out that the repair breaks down while an account is new — which is what
  led to the February cutoff above.
- Pointed out, before I saw any result, that my rating climbed 1165 → 1740 over
  the whole history and that improving players are systematically underrated. That
  turned out not to apply to the final training set: once the provisional era was
  cut, my rating only moves between 1641 and 1740, so the confound is gone rather
  than merely allowed for.
- Computed the bootstrap intervals that show my guess about `s` was effectively a
  coin flip rather than wrong.

### Also written by Claude, and worth being explicit about
- **The interpretation.** The "How sure are you?" section in the writeup, and the
  equivalent section on the site, are Claude's words. It first left that section
  blank for me to fill and I asked it to write it instead. The judgements in it —
  that the answer is "about calibrated", that both of my main guesses were wrong,
  and that the sample is too narrow in range to pin down s — are ones it put to me
  as options and I agreed with. The wording is its.
- **The video.** A scripted walkthrough of the site with subtitles burned in,
  recorded automatically. There is no spoken narration; none of the voice is mine
  because there is no voice.

### What was mine
The question; my guess before seeing any data; choosing the one-parameter model
over the alternatives; the equal-count binning; the symmetric-change assumption
for opponents' ratings; the February data cutoff, taken on the rating-deviation
argument after Claude warned me that the January cutoff's tidier answer was the
wrong reason to choose it; and the decision that the headline should be "about
calibrated" rather than leading with the small lean.
