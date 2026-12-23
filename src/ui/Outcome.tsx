import Link from 'next/link';
import type { RunState } from '../engine/reducer';

const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

/** What the run left standing, with every reason not to trust it beside it. */
export function Outcome({ final, sample, more }: { final: RunState; sample: boolean; more?: string }) {
  const outcome = final.outcome;
  if (!outcome) return null;
  const tied = outcome.comparisons.length > 0 && outcome.comparisons.every((c) => !c.separable);
  const doubts = [
    outcome.doubts?.includes('control-in-final') ? 'a planted weak question reached the end' : '',
    outcome.doubts?.includes('answers-lost') ? `${outcome.lost} of ${outcome.planned} answers were lost` : '',
  ].filter(Boolean);
  return (
    <section className="left" aria-labelledby="left">
      <header>
        <h2 id="left">{count(outcome.winners.length, 'question')} left standing</h2>
        <div className="left__doubts">
          {sample && <p className="tag">Sample data, not a result</p>}
          {doubts.length > 0 && <p>This run is marked unreliable: {doubts.join(', and ')}.</p>}
          {tied && <p>It also can’t tell which of these is best.</p>}
        </div>
      </header>
      <ol>
        {outcome.winners.map((w) => (
          <li key={w.questionId}>
            <span className="left__number">{w.questionId.slice(1)}</span>
            <p className="left__question">{final.questions.find((q) => q.id === w.questionId)?.text}</p>
            {w.separation !== null && (
              <p className="left__odds">
                <b>{w.separation.toFixed(2)}</b> chance that someone who has done the work outscores a bluffer. It could be as low as {w.interval.low.toFixed(2)}.
              </p>
            )}
          </li>
        ))}
      </ol>
      {more && (
        <Link className="button left__more" href={more}>
          Read every answer
        </Link>
      )}
    </section>
  );
}
