import type { Metadata } from 'next';
import Link from 'next/link';
import { recordings } from '../../src/recordings';
import { SiteFooter } from '../../src/ui/SiteFooter';
import { SiteHeader } from '../../src/ui/SiteHeader';
import styles from '../../src/ui/pages.module.css';

export const metadata: Metadata = {
  title: 'Method: IQ Gen',
  description: 'How IQ Gen tests an interview question, what would prove the test wrong, and what it cannot tell you.',
};

const STEPS = [
  ['Eight questions', 'Six are written for the job. Two are planted: questions anyone could answer without having done it.'],
  ['Simulated candidates', 'Each gets a record of which of the job’s tasks they have done. Bluffers have heard of nearly all of them and done none.'],
  ['Blind marking', 'The marker sees answers in shuffled order. It isn’t told who has done the work, or that planted questions exist.'],
  ['A quote for every mark', 'The marker must quote the words a mark rests on, and code checks that the quote is really in the answer.'],
  ['Three rounds', 'The questions that separate people least are dropped. The rest meet new candidates, so a lucky first round doesn’t carry over. A run asks for 130 answers.'],
] as const;

export default function Method() {
  const run = recordings()[0]!;
  return (
    <>
      <SiteHeader here="/method" />
      <main className={styles.method}>
        <h1>How a question is tested</h1>
        <p className={styles.status}>
          <b>Results: pending.</b> The method hasn’t passed its own test yet. Early runs failed and it was changed. Results will go here when there are some, including poor ones.
        </p>

        <section aria-labelledby="idea">
          <h2 id="idea">The question it asks</h2>
          <p>Pick one person who has done the job and one bluffer. How often does the first get the higher mark? A question that can’t tell them apart scores 0.50. A perfect one scores 1.00.</p>
          <p>Each score comes with a range, because a few dozen answers can’t settle it exactly. When two questions are too close to call, the run says so.</p>
        </section>

        <section aria-labelledby="steps">
          <h2 id="steps">What happens in a run</h2>
          <ol className={styles.steps}>
            {STEPS.map(([name, text]) => (
              <li key={name}>
                <h3>{name}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
          <Link className="button" href={`/runs/${run.slug}`}>
            Read every answer in {run.kind === 'sample' ? 'a sample run' : 'a run'}
          </Link>
        </section>

        <section aria-labelledby="wrong">
          <h2 id="wrong">What would prove it wrong</h2>
          <p>The planted questions are the check. If one of them lasts to the final round, that run is marked unreliable. So is a run that loses more than 5% of its answers.</p>
          <p>The rule was written down before the runs it applies to: in three development jobs, no planted question may reach the final. Then two jobs and four planted questions that haven’t been used are run once, and reported whatever they show.</p>
        </section>

        <section aria-labelledby="limits">
          <h2 id="limits">What it can’t tell you</h2>
          <ul>
            <li>The candidates are simulated. Real people may answer differently.</li>
            <li>The answers and the marks come from language models, which may share the same blind spots.</li>
            <li>This isn’t validated hiring science, and IQ Gen never scores real applicants.</li>
          </ul>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
