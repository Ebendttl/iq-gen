import type { Metadata } from 'next';
import Link from 'next/link';
import { recordings } from '../../src/recordings';
import { results, tally, type JobResult, type PlantedResult } from '../../src/replay/results';
import { longDate } from '../../src/ui/facts';
import { SiteFooter } from '../../src/ui/SiteFooter';
import { SiteHeader } from '../../src/ui/SiteHeader';
import styles from '../../src/ui/pages.module.css';

export const metadata: Metadata = {
  title: 'Method and results: IQ Gen',
  description: 'How IQ Gen tests an interview question, what would prove the test wrong, and what happened when it was tried on three jobs.',
};

const STEPS = [
  ['Eight questions', 'Six are written for the job. Two are planted: questions anyone could answer without having done it.'],
  ['Simulated candidates', 'Each gets a record of which of the job’s tasks they have done. Bluffers have heard of nearly all of them and done none.'],
  ['Blind marking', 'The marker sees answers in shuffled order. It isn’t told who has done the work, or that planted questions exist.'],
  ['A quote for every mark', 'The marker must quote the words a mark rests on, and code checks that the quote is really in the answer.'],
  ['Three rounds', 'The questions that separate people least are dropped. The rest meet new candidates, so a lucky first round doesn’t carry over. A run asks for 130 answers.'],
] as const;

const PAPERS = [
  ['2610.12023', 'Ivey and others, 2026,', 'found that simulated participants reproduced how people rated AI interviewers, with an average correlation of 0.86. It judged interviewers, not questions.'],
  ['2506.09796', 'Säuberli, Frassinelli and Plank, 2025,', 'found that language models answer school tests in ways that match people only weakly.'],
  ['2606.18709', 'Chen and others, 2026,', 'found that language models are poor at predicting which reading questions separate stronger students from weaker ones.'],
] as const;

const two = (n: number) => n.toFixed(2);

function Planted({ p }: { p: PlantedResult }) {
  return (
    <li>
      <span>“{p.text}”</span>
      <b>{p.out === null ? 'Reached the final' : `Out in round ${p.out}`}</b>
      {p.separation !== null && (
        <span>
          {two(p.separation)}, from {two(p.low)} to {two(p.high)}
        </span>
      )}
    </li>
  );
}

function Job({ job }: { job: JobResult }) {
  return (
    <article className={styles.job} data-failed={!job.passed || undefined}>
      <header>
        <h3>{job.role}</h3>
        <b>{job.passed ? 'Passed' : 'Didn’t pass'}</b>
      </header>
      <h4>The two planted questions</h4>
      <ul>
        {job.planted.map((p) => (
          <Planted key={p.text} p={p} />
        ))}
      </ul>
      {job.best && (
        <>
          <h4>The best question it wrote</h4>
          <ul>
            <li>
              <span>“{job.best.text}”</span>
              <span>
                {two(job.best.separation)}, from {two(job.best.low)} to {two(job.best.high)}
              </span>
            </li>
          </ul>
        </>
      )}
      <Link href={`/runs/${job.slug}`}>
        Read all {job.marked} answers<span className={styles.unseen}> for {job.role}</span>
      </Link>
    </article>
  );
}

export default function Method() {
  const run = recordings()[0]!;
  const jobs = results();
  const calls = jobs.map((j) => j.calls);
  const cost = Math.max(...jobs.map((j) => j.costUsd));
  return (
    <>
      <SiteHeader here="/method" />
      <main className={styles.method}>
        <h1>How a question is tested</h1>
        <p className={styles.status}>
          <b>The result: it didn’t pass.</b> The method held up in {tally(jobs)}. It needed all of them. <a href="#results">What happened</a> is below, with every answer.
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
            Read every answer in a run
          </Link>
        </section>

        <section aria-labelledby="wrong">
          <h2 id="wrong">What would prove it wrong</h2>
          <p>The planted questions are the check. If one of them lasts to the final round, that run is marked unreliable. So is a run that loses more than 5% of its answers.</p>
          <p>The rule was written down before the runs it applies to: in three development jobs, no planted question may reach the final. Only then would two new jobs, with four unused planted questions, be run to confirm it.</p>
        </section>

        <section id="results" className={styles.results} aria-labelledby="results-title">
          <h2 id="results-title">What happened</h2>
          <p>
            Three jobs were run on {longDate(run.recordedOn)}. All {jobs.reduce((n, j) => n + j.marked, 0)} answers were marked and none were lost. One planted question, “What are your greatest
            strengths?”, reached the final in two of the three.
          </p>
          <div className={styles.jobs}>
            {jobs.map((j) => (
              <Job key={j.slug} job={j} />
            ))}
          </div>
          <h3>Why it got through</h3>
          <p>
            The answers show it. Asked for a strength, people who had done the work nearly always backed it up with something that happened to them. Bluffers listed the duties of the job. The marker could
            tell, except for the engineer, where bluffers did better and the question went out at once.
          </p>
          <p>
            So the question may be better than its reputation. Or simulated candidates may be too ready to tell a story. These runs can’t say which, and only real people could settle it.
          </p>
          <h3>Why it stops here</h3>
          <p>
            The method had already been changed twice after early runs failed. Changing it again until this question lost would be tuning the test to give the answer we wanted. The rule was set in advance,
            so the result stands and the two confirming jobs were not run.
          </p>
          <h3>Read the scores with care</h3>
          <ul>
            <li>A finalist’s score includes the rounds that chose it, which flatters it a little.</li>
            <li>Each job was run once. A second run might rank the questions differently.</li>
            <li>The questions were written the day before, and the same three jobs had been used while the method was being worked out. Every candidate, answer and mark is new.</li>
            <li>
              Each run made {Math.min(...calls)} to {Math.max(...calls)} model calls and took about ten minutes, not counting the questions, with all three side by side on a free key. At list prices that is up to ${cost.toFixed(2)} a run.
            </li>
          </ul>
        </section>

        <section aria-labelledby="limits">
          <h2 id="limits">What it can’t tell you</h2>
          <ul>
            <li>The candidates are simulated. Real people may answer differently.</li>
            <li>The answers and the marks come from language models, which may share the same blind spots.</li>
            <li>This isn’t validated hiring science, and IQ Gen never scores real applicants.</li>
          </ul>
        </section>

        <section aria-labelledby="papers">
          <h2 id="papers">What others have found</h2>
          <p>None of these studies tested interview questions on simulated bluffers, so none of them proves or disproves this method.</p>
          <ul>
            {PAPERS.map(([id, who, found]) => (
              <li key={id}>
                <a href={`https://arxiv.org/abs/${id}`}>{who}</a> {found}
              </li>
            ))}
          </ul>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
