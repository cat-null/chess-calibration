# chess-calibration

**Is my Chess.com rapid rating calibrated against me?** When the rating gap says I
should score X% against an opponent, do I actually score X%?

A one-parameter probability model fitted to my own rated rapid games, checked against
a test set locked away before any analysis.

## The model

Each game is scored 1 for a win, 0.5 for a draw, 0 for a loss. The story is that my
chance of winning depends only on the rating gap:

```
P(I win) = σ( ln(10) · (myRating − oppRating) / s )
```

`s` is the one parameter. Elo's standard formula uses `s = 400` — a 400-point gap
means 10-to-1 odds. Fitting `s` to my own games asks whether 400 is right for me.

Score means log₁₀ likelihood, and `s` is fitted by climbing it on the training set only.

## Running it

```bash
npm install
npm run fetch     # pull rapid games from the Chess.com API, split train/locked
npm run dev       # local preview
npm run check     # the course's upload rules
npm run build     # static build for GitHub Pages
```

## Data

Chess.com Published-Data API, rated standard rapid games of `9rayl1n3`. The site uses
no network at run time — the games are frozen into JSON and imported. See `SOURCES.md`.

## Layout

| Path | What it is |
| --- | --- |
| `app/` | The site. Only this folder is uploaded to the course. |
| `scripts/` | Data fetching. Never part of the upload. |
| `tools/check.mjs` | The course's upload-rule checker. |
| `dev/`, `index.html`, `vite.config.js` | Local preview and the Pages build. |
| `GUESS.md` | My prediction, written before looking at the data. |
| `AI-NOTES.md`, `SOURCES.md` | How AI was used; where the data came from. |
