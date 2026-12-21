// Is my Chess.com rapid rating calibrated against me?
//
// Everything on this page is computed in the browser from the games imported
// below. The one exception is the bootstrap in stats-uncertainty.json, which
// re-fits the parameter 2000 times and is too slow to run here; it is produced
// by scripts/uncertainty.mjs from the same training set.
import {useMemo, useState} from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ELO_S,
  averageGap,
  equalCountBins,
  expectedScore,
  fitS,
  gapOf,
  scoreCurve,
  signedGap,
  totalScore,
  type Game,
} from './model';
import trainData from './games-train.json';
import stats from './stats-uncertainty.json';
import './app.css';

const train = trainData as unknown as Game[];
const BIN_COUNT = 5;

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
const signed = (x: number) => `${x >= 0 ? '+' : '−'}${Math.abs(x).toFixed(3)}`;

export default function App() {
  const [gap, setGap] = useState(0);

  const fitted = useMemo(() => fitS(train), []);
  const curve = useMemo(() => scoreCurve(train, 100, 2000, 96), []);
  const bins = useMemo(() => equalCountBins(train, BIN_COUNT, ELO_S), []);

  const calibration = useMemo(
    () => bins.map(bin => ({
      meanGap: bin.meanGap,
      predicted: Number(bin.predicted.toFixed(4)),
      actual: Number(bin.actual.toFixed(4)),
      n: bin.n,
      label: bin.label,
    })),
    [bins],
  );

  const avgGap = averageGap(bins);
  const leaning = signedGap(bins);
  const atElo = expectedScore(gap, ELO_S);
  const atFitted = expectedScore(gap, fitted);
  const first = train[0];
  const last = train[train.length - 1];

  return (
    <main className="page">
      <h1>Is my Chess.com rapid rating calibrated against me?</h1>
      <p className="lede">
        When the rating gap says I should score 60% against an opponent, do I actually score 60%?
        This looks at {train.length} of my own rated rapid games, played between {first.date} and{' '}
        {last.date}.
      </p>
      <p className="source">
        Data: Chess.com Published-Data API, rated standard rapid games of the account 9rayl1n3.{' '}
        <a href="https://www.chess.com/news/view/published-data-api">About the API</a>
      </p>

      <h2>What I guessed before I looked</h2>
      <div className="card">
        <p>
          I wrote this down before any game result was fetched, so I could be scored against it
          honestly.
        </p>
        <ul>
          <li>
            I score <strong>less than</strong> what the rating gap predicts. <em>70% sure.</em>
          </li>
          <li>
            The best-fitting parameter is <strong>bigger than 400</strong>, meaning rating matters
            less for me and there are more upsets. <em>60% sure.</em>
          </li>
          <li>
            As both favourite and underdog, the ratings are <strong>calibrated</strong> about me.
          </li>
        </ul>
      </div>

      <h2>The model</h2>
      <p>
        The story is that my chance of winning a game depends only on the rating gap between me and
        my opponent. It has one parameter, <strong>s</strong>, which sets how much a gap matters.
      </p>
      <p className="formula">P(I win) = &sigma;( ln(10) &times; (myRating &minus; oppRating) / s )</p>
      <p>
        With s = 400 this is exactly Elo's expected score: a 400-point gap means 10-to-1 odds. So
        fitting s to my own games asks whether 400 is the right number for me. A win counts 1, a
        loss 0, and a draw counts as half a win and half a loss. Score means log<sub>10</sub>{' '}
        likelihood, and higher is better.
      </p>

      <h2>What didn&rsquo;t work: the ratings had the answer baked in</h2>
      <div className="flag">
        <p>
          My first attempt found that a rating gap of just 25 points swung my score from 0.115 to
          0.892. That is impossible, and it was my own mistake.
        </p>
        <p>
          The archive records each player&rsquo;s rating <strong>after</strong> the game, not before
          it. I confirmed this against the API&rsquo;s stats endpoint: my current rating equalled the
          last game&rsquo;s recorded rating even though I lost that game. So winning lifted my rating
          and pushed my opponent&rsquo;s down, and the &ldquo;gap&rdquo; was partly just a restatement
          of who won.
        </p>
        <p>
          The fix: my rating before a game is the rating recorded for my previous game, which is
          exact because every rated rapid game is in the list. My opponent&rsquo;s is their recorded
          rating plus whatever I gained, which assumes their rating moved by as much as mine did.
          That is approximate &mdash; Glicko is not exactly zero-sum &mdash; but the changes here are
          1 to 13 points, which is small next to the gaps being compared. Every number below uses the
          repaired ratings.
        </p>
      </div>

      <h2>Which s fits my games best?</h2>
      <div className="chart" role="img" aria-label={`Score for each value of s, from 100 to 2000. The curve is nearly flat, peaking at s = ${fitted} with a score of ${totalScore(train, fitted).toFixed(2)}, barely above the score of ${totalScore(train, ELO_S).toFixed(2)} at Elo's s = 400.`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={curve} margin={{top: 10, right: 20, bottom: 40, left: 10}}>
            <CartesianGrid strokeDasharray="3 3" stroke="#d7dde3" />
            <XAxis
              dataKey="s"
              type="number"
              domain={[100, 2000]}
              tick={{fontSize: 14, fill: '#41505f'}}
              label={{value: 'parameter s', position: 'insideBottom', offset: -28, fontSize: 16}}
            />
            <YAxis
              tick={{fontSize: 14, fill: '#41505f'}}
              width={74}
              label={{value: 'score (log10)', angle: -90, position: 'insideLeft', fontSize: 16}}
            />
            <Tooltip
              formatter={(value: number) => [value.toFixed(3), 'score']}
              labelFormatter={(value: number) => `s = ${value}`}
            />
            <ReferenceLine x={ELO_S} stroke="#6b6256" strokeDasharray="5 4" label={{value: "Elo's 400", position: 'top', fontSize: 14}} />
            <ReferenceLine x={fitted} stroke="#a8431f" label={{value: `best fit ${fitted}`, position: 'top', fontSize: 14}} />
            <Line dataKey="score" stroke="#1f5fa8" strokeWidth={3} dot={false} name="score" />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="chart-note">
        The peak sits at <strong>s = {fitted}</strong>, close to Elo&rsquo;s 400. But the curve is
        almost flat: moving from 400 to {fitted} improves the score by only{' '}
        {stats.scoreGainOverElo.toFixed(4)} log<sub>10</sub> units over {train.length} games.
        Resampling those games puts s anywhere between {stats.fittedSLow} and {stats.fittedSHigh},
        and {pct(stats.shareOfResamplesAbove400)} of resamples land above 400. My games simply
        cannot tell 360 from 400.
      </p>

      <h2>Predicted against actual, by rating gap</h2>
      <p>
        Here the games are split into {BIN_COUNT} groups of the same size, cut at rating-gap
        quantiles rather than round numbers. With {train.length} games, even bins would leave some
        holding a handful of games, and the average gap would then swing on those.
      </p>
      <div className="chart" role="img" aria-label="Predicted score against actual score for five rating-gap bins. The two lines track each other closely, with actual score slightly above predicted in four of the five bins. The table below lists every value.">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={calibration} margin={{top: 10, right: 20, bottom: 40, left: 10}}>
            <CartesianGrid strokeDasharray="3 3" stroke="#d7dde3" />
            <XAxis
              dataKey="meanGap"
              type="number"
              tick={{fontSize: 14, fill: '#41505f'}}
              label={{value: 'mean rating gap in the bin', position: 'insideBottom', offset: -28, fontSize: 16}}
            />
            <YAxis
              domain={[0, 1]}
              tick={{fontSize: 14, fill: '#41505f'}}
              width={74}
              label={{value: 'score', angle: -90, position: 'insideLeft', fontSize: 16}}
            />
            <Tooltip
              formatter={(value: number, name: string) => [value.toFixed(3), name]}
              labelFormatter={(value: number) => `mean gap ${value > 0 ? '+' : ''}${value}`}
            />
            <Legend verticalAlign="top" height={30} wrapperStyle={{fontSize: 16}} />
            <Line dataKey="predicted" name="predicted by Elo's 400" stroke="#1f5fa8" strokeWidth={3} dot={{r: 5}} />
            <Line dataKey="actual" name="what I actually scored" stroke="#a8431f" strokeWidth={3} dot={{r: 5}} />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <table>
        <caption>
          Every bin, with the rating-gap range it covers. The average gap is the mean of the last
          column, ignoring sign.
        </caption>
        <thead>
          <tr>
            <th scope="col">Rating gap</th>
            <th scope="col">Games</th>
            <th scope="col">Predicted</th>
            <th scope="col">Actual</th>
            <th scope="col">Difference</th>
          </tr>
        </thead>
        <tbody>
          {bins.map(bin => (
            <tr key={bin.label}>
              <th scope="row">{bin.label}</th>
              <td className="num">{bin.n}</td>
              <td className="num">{bin.predicted.toFixed(3)}</td>
              <td className="num">{bin.actual.toFixed(3)}</td>
              <td className="num">{signed(bin.actual - bin.predicted)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="chart-note">
        <strong>Average gap: {avgGap.toFixed(3)}.</strong> Taking the sign into account it is{' '}
        {signed(leaning)}, meaning I scored a little <em>above</em> what the rating predicted.
      </p>

      <h2>Try a rating gap yourself</h2>
      <div className="slider-row">
        <label htmlFor="gap">
          Rating gap between me and my opponent: {gap > 0 ? '+' : ''}
          {gap} points {gap > 0 ? '(I am the favourite)' : gap < 0 ? '(I am the underdog)' : '(evenly matched)'}
        </label>
        <input
          id="gap"
          type="range"
          min={-400}
          max={400}
          step={10}
          value={gap}
          onChange={event => setGap(Number(event.target.value))}
        />
      </div>
      <div className="readout" aria-live="polite">
        <div>
          <span className="big">{pct(atElo)}</span>
          <span className="tag">
            <span className="swatch" style={{background: '#6b6256'}} /> predicted by Elo&rsquo;s s = 400
          </span>
        </div>
        <div>
          <span className="big">{pct(atFitted)}</span>
          <span className="tag">
            <span className="swatch" style={{background: '#a8431f'}} /> predicted by my best fit s = {fitted}
          </span>
        </div>
        <div>
          <span className="big">{signed(atFitted - atElo)}</span>
          <span className="tag">difference between them</span>
        </div>
      </div>

      <h2>The locked test set</h2>
      <div className="sealed">
        <p>
          <strong>Still sealed.</strong> Before any analysis, the newest 20% of my games by date
          &mdash; 29 games, played between 2026-12-11 and 2026-12-20 &mdash; were split off and set
          aside. Nothing above has been fitted, tuned or even looked at on those games, and no result
          has been computed from them yet.
        </p>
        <p>
          They get opened once, at the end, to check whether the answer holds on games the model
          never saw.
        </p>
      </div>

      <h2>So, is it calibrated?</h2>
      <p className="answer">
        As far as {train.length} games can tell: yes, about calibrated &mdash; and Elo&rsquo;s 400
        fits me fine.
      </p>
      <p>
        I scored {stats.actualMeanScore.toFixed(3)} on average where the rating predicted{' '}
        {stats.predictedMeanScore.toFixed(3)}, a lean of {signed(stats.difference)} in my favour. It
        is the right direction to be wrong in, but it is not a finding: resampling my games puts that
        lean anywhere from {signed(stats.signedGapLow)} to {signed(stats.signedGapHigh)}, and{' '}
        {pct(stats.shareOfResamplesBelowZero)} of resamples put it below zero altogether.
      </p>

      <h3>How sure am I?</h3>
      <ul>
        <li>
          <strong>I was wrong about the direction.</strong> I was 70% sure I scored{' '}
          <em>less</em> than predicted. I scored more, though not by enough to be certain of even
          that.
        </li>
        <li>
          <strong>My guess about s was a coin flip.</strong> I was 60% sure it was above 400. The
          best fit is {fitted}, but {pct(stats.shareOfResamplesAbove400)} of resamples say above 400,
          so the data does not settle it either way.
        </li>
        <li>
          <strong>My throwaway guess was the best one.</strong> I added &ldquo;calibrated as both
          favourite and underdog&rdquo; as an afterthought, and it is the one the data supports.
        </li>
        <li>
          <strong>What would change my mind:</strong> more games. {train.length} is few, and my
          rating climbed from about 1165 to 1740 across them. A player improving that fast is
          underrated for much of the period, which is a plausible cause of the small lean &mdash; and
          it is testable by splitting on date once there are enough games to do it.
        </li>
      </ul>

      <footer>
        <p className="source">
          Data: Chess.com Published-Data API, rated standard rapid games of 9rayl1n3, fetched 21
          December 2026. Ratings before each game were reconstructed as described above. Built for the
          Probability for AI final project.
        </p>
      </footer>
    </main>
  );
}
