# Is my Chess.com rapid rating calibrated against me?

Kyl Justin "Jiro" Perez · Probability for AI, Fall 2026

## The question

A chess rating is a prediction. When the rating gap between me and my opponent
says I should score 60%, the claim is that over many such games I really will
score about 60%. I wanted to know whether that claim holds for one particular
player: me. Anyone who reads a rating as a statement about their own strength
should care, because an uncalibrated rating quietly mis-sets expectations every
game.

Before looking at any data I wrote down a guess: that I score **less** than the
rating gap predicts (70% sure), and that the best-fitting parameter below is
**bigger** than Elo's 400 (60% sure). As an afterthought I added that I thought
the ratings were **calibrated** about me as both favourite and underdog.

## The data

Every rated, standard **rapid** game on my Chess.com account `9rayl1n3`, read
from the Published-Data API's monthly archives on 21 December 2026: 18 archives,
**147 games** from August 2025 to December 2026. Blitz and bullet are separate
rating pools and are excluded, as are variants and unrated games.

**Two mistakes shaped this project more than the model did.**

*First, the ratings had the answer baked in.* The archive records each player's
rating **after** the game. My first run found that a 25-point rating gap swung my
score from 0.115 to 0.892 — impossible, and a sign that the predictor contained
the outcome: winning lifts my rating and pushes my opponent's down. I confirmed
the field was post-game against the API's stats endpoint, where my current rating
equals the last game's recorded rating even though I lost that game. The repair:
my pre-game rating is the rating recorded for my *previous* game (exact, since
every rated rapid game is in the list), and my opponent's is their recorded rating
plus whatever I gained.

*Second, that repair has a limit I initially understated.* It assumes both
players' ratings move by similar amounts, which is false while an account is new
and its rating deviation is high. Across the full history my rating changes run
from 1 to **167** points (median 11); at worst the repair handed an opponent a
rating of 1310 when their real rating was nearer 1151. From February 2026 onward
no game moves more than 16 points, so **training games start there** — 41 dropped,
leaving **76**, spanning 2026-02-03 to 2026-12-11.

The cutoff is by **date**, deliberately not by the size of the rating change:
a surprising result moves the rating more (games with changes over 20 points
scored 0.650 against 0.527 for small-change games), so filtering on change size
would quietly drop upsets and bias everything towards looking calibrated.

## The model

The story: my chance of winning depends only on the rating gap. One parameter,
*s*, sets how much a gap matters.

> P(I win) = σ( ln(10) × (my rating − opponent's rating) / s )

With *s* = 400 this is exactly Elo's expected score — a 400-point gap means
10-to-1 odds — so fitting *s* asks whether 400 is right for me. A win counts 1, a
loss 0, and a draw counts as half a win and half a loss, contributing
0.5·log₁₀σ(·) + 0.5·log₁₀(1−σ(·)). Score means log₁₀ likelihood, higher is
better. I found *s* by climbing the score over a grid one point wide.

## The test

Before any analysis I split off the newest 20% of games by date — **29 games**
from 11 to 20 December 2026 — as a locked test set. Nothing was fitted, tuned or
looked at on them. It was **not** filtered by the February cutoff and was not
altered when that cutoff was introduced (verified by hashing its contents before
and after), because all its games already sit in the settled era. It was opened
once, at the end, scored with the *s* fitted on the 76 training games alone.

## Results

![Score against the parameter s. The curve rises to a shallow peak at s = 209 and falls away slowly. Elo's 400 is marked with a dashed line and sits inside the shaded 95% resampling interval of 110 to 600.](figure-1-score-curve.svg)
![Predicted against actual score for five equal-sized rating-gap bins. The two lines track each other within the expected scatter in four of five bins; in the leftmost bin the actual score sits below the predicted one.](figure-2-calibration.svg)

**Figure 1 — Score against the parameter *s*.** The curve peaks at **209**, but
is shallow: its 95% interval runs from **110 to 600**, and only **7.2%** of
resamples put *s* above 400. *What to see: Elo's 400 sits inside the interval but
near its top.*

**Figure 2 — Predicted against actual score, by rating-gap bin.** Five bins of
equal size, cut at rating-gap quantiles. *What to see: the lines track each other
closely except in the leftmost bin, where as a heavy underdog I scored 0.200
against a predicted 0.391 — the 15 games that pull s downwards.*

On the 76 training games I scored **0.513** where Elo's 400 predicted **0.510** —
a lean of **+0.003**, essentially zero. Its 95% interval runs from −0.094 to
+0.107, with 46.8% of resamples below zero. The average gap is **0.079** at
*s* = 400 and **0.057** at the fitted 209.

On the 29 locked games the model predicted **49.5%** and I scored **48.3%**: a
miss of **1.2 percentage points** on games it had never seen, with an interval
from −0.186 to +0.179.

## How sure are you?

> **JIRO — WRITE THIS SECTION. Delete this block when you do.** Four or five
> sentences in your own voice. It does not need to be polished; it needs to be
> yours. The facts to write from:
>
> - My rating is about calibrated against me, and Elo's 400 fits fine.
> - I was wrong twice. I guessed I'd score **less** than predicted (70% sure) and
>   scored almost exactly what was predicted. I guessed *s* was **above 400**
>   (60% sure); the fit says 209, and only 7.2% of resamples put it above 400.
> - The optional guess I added as an afterthought — calibrated as both favourite
>   and underdog — is the one that held up.
> - What limits my confidence is **range**, not just count: the rating gaps only
>   run −132 to +154, so *s* could be anywhere from 110 to 600. The *s* = 209
>   estimate also leans on 15 underdog games, about 1.6 standard errors out.
> - What would change my mind: a few hundred more games, including some against
>   much stronger and much weaker opponents.

<!--
FALLBACK ONLY - this is the agent's draft, kept in case there is no time to
write the section above. It is not in Jiro's voice, so prefer his own words.
Everything between these markers is stripped before the PDF is rendered.

As far as these games can tell, my rapid rating is **about calibrated** against
me, and Elo's 400 fits me fine.

I was **wrong twice**. I was 70% sure I scored less than predicted; I scored
almost exactly what was predicted. I was 60% sure *s* was above 400; the fit puts
it below, and only 7.2% of resamples agree with me — if anything my rating
separates me from my opponents more sharply than Elo assumes. The guess I added as
an afterthought, that the ratings are calibrated about me, is the one the data
supports.

What stops me being confident is range, more than quantity. Because the usable
games all sit in a settled stretch of my history, my rating only moves between
1641 and 1740 and the rating gaps run from −132 to +154. There is little range
there from which to pin down *s*, which is why its interval spans 110 to 600. The
*s* = 209 estimate also rests largely on 15 underdog games, about 1.6 standard
errors from the prediction, so I would not lean on it. **What would change my
mind:** a few hundred more games, including some against much stronger and much
weaker opponents.

The honest summary is that I set out to catch my rating being wrong about me, and
instead caught myself being wrong about my rating — twice in the guess, and twice
more in how I read the data.
-->

## Sources

- Chess.com Published-Data API — monthly game archives and player stats for
  `9rayl1n3`. <https://www.chess.com/news/view/published-data-api>. Public data
  under Chess.com's Terms of Service; these are my own games.
- Code, data and figures: <https://github.com/cat-null/chess-calibration>
- AI use is recorded in `AI-NOTES.md` in that repository.
