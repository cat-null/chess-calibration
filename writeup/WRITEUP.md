# Is my Chess.com rapid rating calibrated against me?

Kyl Justin "Jiro" Perez · Probability for AI, Fall 2026

## The question

Chess ratings are a prediction. When the rating gap between me and my opponent
says I should score 60%, the claim is that over many such games I really will
score about 60%. I wanted to know whether that claim holds for one particular
player: me. Anyone who uses a rating to decide whether a result was good should
care, because an uncalibrated rating quietly mis-sets expectations every game.

Before looking at any data I wrote down a guess: that I score **less** than the
rating gap predicts (70% sure), and that the best-fitting parameter in the model
below is **bigger** than Elo's 400 (60% sure). As an afterthought I added that I
thought the ratings were **calibrated** about me both as favourite and as
underdog.

## The data

Every rated, standard **rapid** game on my Chess.com account `9rayl1n3`, read
from the Published-Data API's monthly archives on 21 December 2026: 18 archives,
**147 games**, played between August 2025 and December 2026. I kept the end
date, my colour, both ratings and the result. Blitz and bullet are separate
rating pools, so they are excluded, as are variants and unrated games.

**One problem dominated the data work, and I nearly shipped a wrong answer
because of it.** The archive records each player's rating *after* the game, not
before it. My first run found that a rating gap of 25 points swung my score from
0.115 to 0.892 — impossible for 25 rating points, and a clue that the predictor
contained the outcome. Winning lifts my rating and pushes my opponent's down, so
the "gap" was partly a restatement of who won. I confirmed the field was
post-game against the API's stats endpoint: my current rating equals the last
game's recorded rating even though I lost that game.

The repair: my rating before a game is the rating recorded for my *previous*
game — exact, because every rated rapid game is in the list. My opponent's is
their recorded rating plus whatever I gained, which assumes their rating moved by
as much as mine. Glicko is not exactly zero-sum, so that part is approximate,
but the changes here are 1 to 13 points, small next to the gaps being compared.
The first game is dropped for having no predecessor, leaving **146**.

## The model

The story: my chance of winning depends only on the rating gap. One parameter,
*s*, sets how much a gap matters.

> P(I win) = σ( ln(10) × (my rating − opponent's rating) / s )

With *s* = 400 this is exactly Elo's expected score — a 400-point gap means
10-to-1 odds — so fitting *s* to my own games asks whether 400 is right for me.
A win counts 1, a loss 0, and a draw counts as half a win and half a loss,
contributing 0.5·log₁₀σ(·) + 0.5·log₁₀(1−σ(·)). Score means log₁₀ likelihood and
higher is better. I found *s* by climbing the score over a grid one point wide.

## The test

Before any analysis I split off the newest 20% of games by date — **29 games**
from 11 to 20 December 2026 — as a locked test set. Nothing was fitted, tuned or
even looked at on them. They were opened once, at the end, scored with the
*s* = 360 fitted on the 117 training games alone.

## Results

**Figure 1 — Score against the parameter *s*.** The curve peaks at *s* = 360,
close to Elo's 400, but it is nearly flat: moving from 400 to 360 improves the
score by only 0.0107 log₁₀ units across 117 games. Resampling the games puts *s*
anywhere between 187 and 1069. *What to see: there is no sharp peak. My games
cannot tell 360 from 400.*

**Figure 2 — Predicted against actual score, by rating-gap bin.** Five bins
holding equal numbers of games, cut at rating-gap quantiles rather than round
numbers, because 147 games split into even 200-point bands would leave some
holding a handful. *What to see: the two lines track each other, with actual
slightly above predicted in four of five bins.*

On the 117 training games I scored **0.568** where the rating predicted
**0.507** — a lean of **+0.062** in my favour, with an average gap of **0.082**.
The lean's 95% interval runs from −0.029 to +0.150, and 9.3% of resamples put it
below zero.

On the 29 locked games the model predicted **49.4%** and I scored **48.3%**: a
miss of about one percentage point on games it had never seen. That difference's
interval runs from −0.18 to +0.17.

## How sure are you?

*(Jiro — rewrite this section in your own words before submitting.)*

As far as 147 games can tell, my rapid rating is **about calibrated** against me,
and Elo's 400 fits me fine.

I was **wrong about the direction**: I was 70% sure I scored less than predicted,
and I scored more. My guess about *s* was effectively a **coin flip** — the best
fit is below 400, but 41.4% of resamples put it above. The guess I added as an
afterthought, that the ratings are calibrated about me, is the one the data
supports.

What stops me being confident is the sample. 147 games is few, and 29 test games
cannot distinguish a one-point miss from a fifteen-point one. My rating also
climbed from about 1165 to 1740 across the period, and a player improving that
fast is underrated for much of it — a plausible cause of the small lean, and the
opposite of what I guessed. **What would change my mind:** a few hundred more
games, enough to split by date and test the improvement explanation directly.

The honest summary is that I set out to catch my rating being wrong about me, and
instead caught myself being wrong about my rating — twice, once in the guess and
once in the data.

## Sources

- Chess.com Published-Data API — monthly game archives and player stats for
  `9rayl1n3`. <https://www.chess.com/news/view/published-data-api>. Public data
  under Chess.com's Terms of Service; these are my own games.
- Code and data: <https://github.com/cat-null/chess-calibration>
- AI use is recorded in `AI-NOTES.md` in that repository.
