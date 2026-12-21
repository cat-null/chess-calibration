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
import locked from './stats-locked.json';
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
        </p>
        <p>
          That assumption has a limit, and it caught me out a second time. It only holds when both
          players&rsquo; ratings move by similar amounts. While my account was new my rating swung in
          big jumps &mdash; up to 167 points in one game &mdash; while an established opponent moved
          only a few, so applying my change to them invented ratings they never had. In the worst
          case it pushed an opponent from 1143 to 1310 when their real rating was nearer 1151.
        </p>
        <p>
          So the training games start at February 2026, after which no game moves more than 16
          points. The cutoff is by <em>date</em> on purpose, never by the size of the rating change:
          a surprising result moves the rating more, so dropping big-change games would quietly drop
          upsets and bias everything towards looking calibrated. The locked test set is not filtered
          &mdash; all of its games are from December 2026, where the assumption already holds, and
          leaving it alone keeps the sealed set exactly as it was split.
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
        The peak sits at <strong>s = {fitted}</strong>, <em>below</em> Elo&rsquo;s 400 &mdash; which
        would mean rating gaps separate my results a little more sharply than Elo assumes, with
        fewer upsets rather than more. That is the opposite of what I guessed.
      </p>
      <p className="chart-note">
        But the peak is shallow. Moving from 400 to {fitted} gains{' '}
        {stats.scoreGainOverElo.toFixed(3)} log<sub>10</sub> units across {train.length} games, and
        resampling those games puts s anywhere between {stats.fittedSLow} and {stats.fittedSHigh}
        &mdash; an interval that still contains 400. Only{' '}
        {pct(stats.shareOfResamplesAbove400)} of resamples land above 400, so the lean below it is
        the one thing on this chart that points anywhere; the value itself is not pinned down.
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
        {signed(leaning)}: the bins cancel almost exactly, so there is no systematic lean in either
        direction. The one bin that misses badly is the leftmost, where as a heavy underdog I scored{' '}
        {bins[0].actual.toFixed(3)} against a predicted {bins[0].predicted.toFixed(3)} &mdash; and it
        is {bins[0].n} games.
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
      <p>
        Before any analysis, the newest 20% of my games by date &mdash; {locked.lockedGames} games
        played between {locked.from} and {locked.to} &mdash; were split off and set aside. Nothing
        above was fitted, tuned or even looked at on them. They were opened once, on{' '}
        {locked.openedOn}, using the s = {locked.fittedSFromTraining} fitted on the training games
        alone.
      </p>
      <div className="card">
        <div className="readout">
          <div>
            <span className="big">{pct(locked.predictedMeanScore)}</span>
            <span className="tag">predicted on games never seen</span>
          </div>
          <div>
            <span className="big">{pct(locked.actualMeanScore)}</span>
            <span className="tag">what I actually scored</span>
          </div>
          <div>
            <span className="big">{signed(locked.difference)}</span>
            <span className="tag">difference</span>
          </div>
        </div>
      </div>
      <p>
        The model predicted {pct(locked.predictedMeanScore)} and I scored{' '}
        {pct(locked.actualMeanScore)} &mdash; a miss of about one percentage point on games it had
        never seen. That is the single strongest piece of evidence on this page, because the
        parameter was never refitted here.
      </p>
      <p>
        It is also weak evidence, and it would be dishonest to pretend otherwise. With{' '}
        {locked.lockedGames} games, resampling puts that difference anywhere from{' '}
        {signed(locked.differenceLow)} to {signed(locked.differenceHigh)}, and{' '}
        {pct(locked.shareOfResamplesBelowZero)} of resamples put it below zero. The test agrees with
        &ldquo;calibrated&rdquo;; it could not have ruled out much else.
      </p>

      <table>
        <caption>
          The test games in three bins rather than five &mdash; {locked.lockedGames} games split five
          ways would leave about six per bin, and a mean of six scores says almost nothing.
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
          {locked.binRows.map(row => (
            <tr key={row.label}>
              <th scope="row">{row.label}</th>
              <td className="num">{row.n}</td>
              <td className="num">{row.predicted.toFixed(3)}</td>
              <td className="num">{row.actual.toFixed(3)}</td>
              <td className="num">{signed(row.actual - row.predicted)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="chart-note">
        The bins scatter much more than the training ones did &mdash; an average gap of{' '}
        {locked.averageGap.toFixed(3)} against {avgGap.toFixed(3)} on training. The last row looks
        alarming: as the favourite I scored {locked.binRows[2].actual.toFixed(2)} where{' '}
        {locked.binRows[2].predicted.toFixed(2)} was predicted. But ten games carry a standard error
        of about 0.16, so that is roughly two standard errors on a bin produced by cutting{' '}
        {locked.lockedGames} games into thirds. Across all three bins the differences cancel to{' '}
        {signed(locked.signedGap)}, which is what noise looks like. I read it as scatter, not as a
        finding.
      </p>

      <h2>So, is it calibrated?</h2>
      <p className="answer">
        As far as {train.length} games can tell: yes, about calibrated &mdash; and Elo&rsquo;s 400
        fits me fine.
      </p>
      <p>
        I scored {stats.actualMeanScore.toFixed(3)} on average where the rating predicted{' '}
        {stats.predictedMeanScore.toFixed(3)} &mdash; a lean of {signed(stats.difference)}, which is
        essentially zero. Resampling my games puts it anywhere from {signed(stats.signedGapLow)} to{' '}
        {signed(stats.signedGapHigh)}, with {pct(stats.shareOfResamplesBelowZero)} of resamples
        falling below zero: as close to a coin flip about the direction as you could ask for.
      </p>
      <p>
        The locked games back this up as far as they can. On {locked.lockedGames} games the model
        had never seen, it predicted {pct(locked.predictedMeanScore)} and I scored{' '}
        {pct(locked.actualMeanScore)}. The lean towards being underrated did not survive into the
        test, which is itself a small argument that it was never there.
      </p>

      <h3>How sure am I?</h3>
      <ul>
        <li>
          <strong>I was wrong about the direction.</strong> I was 70% sure I scored <em>less</em>{' '}
          than predicted. I scored almost exactly what was predicted &mdash; a lean of{' '}
          {signed(stats.difference)}, which is as close to nothing as this many games can measure.
        </li>
        <li>
          <strong>I was wrong about s too, and this time clearly.</strong> I was 60% sure it was
          above 400. The best fit is {fitted}, and only{' '}
          {pct(stats.shareOfResamplesAbove400)} of resamples put it above 400. If anything my rating
          separates me from my opponents <em>more</em> sharply than Elo&rsquo;s 400 assumes, not
          less. That said, {fitted} rests largely on {bins[0].n} games as a heavy underdog, where I
          scored {bins[0].actual.toFixed(2)} against a predicted {bins[0].predicted.toFixed(2)} -
          about 1.6 standard errors, so I would not lean on it.
        </li>
        <li>
          <strong>My throwaway guess was the best one.</strong> I added &ldquo;calibrated as both
          favourite and underdog&rdquo; as an afterthought, and it is the one the data supports.
        </li>
        <li>
          <strong>What would change my mind:</strong> more games, and a wider spread of opponents.
          {' '}{train.length} games is few, and because they all sit in a settled stretch of my
          rating history the gaps run only from &minus;132 to +154. There is simply not much range
          there from which to pin down s &mdash; its interval runs from {stats.fittedSLow} to{' '}
          {stats.fittedSHigh}. A few hundred more games, including some against much stronger and
          much weaker opponents, would settle it.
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
