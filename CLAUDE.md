# chess-calibration

Asks whether Chess.com's rapid rating is calibrated against one player: when the
rating gap predicts I should score X%, do I actually score X%? Fits a one-parameter
logistic model to my own rated rapid games and checks it against a locked test set.
Ships as a static React site (course submission + GitHub Pages).

Built for the Stanford *Probability for AI* final project, so the course's upload
rules below are hard constraints, not preferences.

## Hard rules for `app/` — the upload is rejected if any is broken

Only `app/` is uploaded, and it is uploaded **flat** (a student on a phone uploads
files without their folders), so every filename in `app/` must be unique.

- `app/App.tsx` default-exports a React component.
- Import **only** from `react`, `recharts`, `styled-components`, `react-icons/fa`,
  `sweetalert2`, `katex`, and relative paths inside `app/`. **Never add a package
  to `package.json`.**
- **No network at run time**: no `fetch`, `XMLHttpRequest`, `WebSocket`,
  `EventSource`, `sendBeacon`, dynamic `import()`, `require()`, CSS `@import`, or
  any `http(s)://` address that loads something. Data is frozen into `.json` files
  inside `app/` and imported. `href` links to sources are fine.
- **No unsafe code**: no `eval`, `new Function`, string `setTimeout`/`setInterval`,
  `document.cookie`, `localStorage`/`sessionStorage`/`indexedDB`, `window.open`,
  `window.top`/`window.parent`, `dangerouslySetInnerHTML`, or `<script>`,
  `<iframe>`, `<object>`, `<embed>` in JSX.
- Import pictures (`import cat from './cat.png'`), never reference them by path.
- Budget: ≤1 MB code, ≤5 MB data and pictures.
- Accessibility: text ≥16 px, alt text on every image, every control keyboard-usable
  and labelled, contrast ≥3:1.

**Run `node tools/check.mjs` after every change to `app/` and fix everything it
reports before claiming done.** It is the course's own checker, copied in.

## The locked test set

`app/games-locked.json` is the newest 20% of games by date, split before any
analysis. **Never read, summarise, print or fit on it** until Jiro explicitly says
to open it — once, at the end. Fit and tune only on `app/games-train.json`.

## Course vocabulary (use these words, they are graded on)

- A **model** is a probabilistic story with **parameters**. Say "parameter", never "knob".
- **Score** means log₁₀ likelihood; higher is better.
- Calibration words are **calibrated**, **overconfident**, **underconfident**. The only
  calibration number the course uses is the **average gap**.
- A draw counts as half a win and half a loss: it contributes
  `0.5·log₁₀ σ(·) + 0.5·log₁₀(1 − σ(·))`.

## Jiro makes the calls

The question, the guess, the model's story and parameters, what to lock away, and what
the results mean are his decisions. Offer two or three options with one line each and
let him pick. Never invent data; label anything simulated as "simulated". Log what the
agent did and what Jiro decided in `AI-NOTES.md`, and cite every source in `SOURCES.md`
*and* on the page itself.

## `pai-chess-calibration/`

The course's starter bundle, kept as a local reference only. **It is not part of this
repo — never stage or commit it**, and it is deliberately absent from `.gitignore`.
Always `git add` explicit paths; never `git add -A` or `git add .`.
