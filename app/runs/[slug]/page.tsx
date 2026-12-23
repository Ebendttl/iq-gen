import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { replay } from '../../../src/engine/reducer';
import { recordings } from '../../../src/recordings';
import { answersOf } from '../../../src/replay/answers';
import { Answers } from '../../../src/ui/Answers';
import { CopyLink } from '../../../src/ui/CopyLink';
import { longDate, modelsOf, tookOf } from '../../../src/ui/facts';
import { Outcome } from '../../../src/ui/Outcome';
import { Replay } from '../../../src/ui/Replay';
import { SiteHeader } from '../../../src/ui/SiteHeader';
import styles from '../../../src/ui/pages.module.css';

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => recordings().map(({ slug }) => ({ slug }));

const find = async ({ params }: Props) => {
  const { slug } = await params;
  return recordings().find((r) => r.slug === slug) ?? notFound();
};

export async function generateMetadata(props: Props): Promise<Metadata> {
  const run = await find(props);
  const { role } = replay(run.events);
  const sample = run.kind === 'sample';
  return {
    title: `${role}: ${sample ? 'a sample run' : 'a recorded run'} of IQ Gen`,
    description: `Eight interview questions for a ${role}, tested on simulated candidates, with every answer and mark.${sample ? ' Sample data, not a result.' : ''}`,
    // Development data is for looking at, not for search results.
    robots: sample ? { index: false } : undefined,
  };
}

export default async function RunPage(props: Props) {
  const run = await find(props);
  const final = replay(run.events);
  const sample = run.kind === 'sample';
  const outcome = final.outcome;
  return (
    <>
      <SiteHeader />
      <main>
        <section className={styles.intro} aria-labelledby="role">
          <h1 id="role">{final.role}</h1>
          <div>
            {sample && <p className="tag">Sample data, not a result</p>}
            <dl className={styles.facts}>
              <div>
                <dt>{sample ? 'Made' : 'Recorded'}</dt>
                <dd>{longDate(run.recordedOn)}</dd>
              </div>
              <div>
                <dt>Models</dt>
                <dd>{modelsOf(final)}</dd>
              </div>
              {outcome && (
                <div>
                  <dt>Answers marked</dt>
                  <dd>
                    {final.totals.graded} of {outcome.planned}
                  </dd>
                </div>
              )}
              {tookOf(final) && (
                <div>
                  <dt>Took</dt>
                  <dd>{tookOf(final)} on Gemini’s free tier</dd>
                </div>
              )}
            </dl>
            <div className={styles.actions}>
              <CopyLink />
            </div>
          </div>
        </section>
        <Replay events={run.events} notice={`${sample ? 'A development run from' : 'Recorded on'} ${longDate(run.recordedOn)}, using ${modelsOf(final)}.`} sample={sample} />
        <Outcome final={final} sample={sample} />
        <Answers questions={answersOf(final)} />
      </main>
      <footer className="foot">
        <p>The candidates are simulated. This is not validated hiring science, and IQ Gen never scores real applicants.</p>
      </footer>
    </>
  );
}
