import Link from 'next/link';
import type { RunState } from '../engine/reducer';
import { tally, type JobResult } from '../replay/results';

const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

/** What the run left standing, with every reason not to trust it beside it. */
export function Outcome({ final, sample, rest = [] }: { final: RunState; sample: boolean; rest?: JobResult[] }) {
  const outcome = final.outcome;
  if (!outcome) return null;
  const tied = outcome.comparisons.length > 0 && outcome.comparisons.every((c) => !c.separable);
  const doubts = [
    outcome.doubts?.includes('control-in-final') ? 'a planted weak question reached the end' : '',
    outcome.doubts?.includes('answers-lost') ? `${outcome.lost} of ${outcome.planned} answers were lost` : '',
  ].filter(Boolean);
  return (
    <section className="left" id="left" aria-labelledby="left-title">
      <header>
        <h2 id="left-title">{count(outcome.winners.length, 'question')} left standing</h2>
        <div className="left__doubts">
          {sample && <p className="tag">Sample data, not a result</p>}
          {doubts.length > 0 ? (
            <p>This run is marked unreliable: {doubts.join(', and ')}.</p>
          ) : (
            <p>Both planted questions were struck out, so this run passed its own check.</p>
          )}
          {tied && <p>It can’t tell which of these is best.</p>}
          {rest.some((j) => !j.passed) && (
            <p>
              <b>Most runs didn’t pass.</b> The check held in {tally([...rest, { passed: outcome.reliable } as JobResult])}. <Link href="/method#results">See all the results.</Link>
            </p>
          )}
        </div>
      </header>
      <ol>
        {outcome.winners.map((w) => (
          <li key={w.questionId}>
            <span className="left__number">{w.questionId.slice(1)}</span>
            <p className="left__question">
              {final.questions.find((q) => q.id === w.questionId)?.text}
              {final.questions.find((q) => q.id === w.questionId)?.source === 'control' && <small>Planted to fail</small>}
            </p>
            {w.separation !== null && (
              <p className="left__odds">
                <b>{w.separation.toFixed(2)}</b> chance that someone who has done the work outscores a bluffer. It could be as low as {w.interval.low.toFixed(2)}.
              </p>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
