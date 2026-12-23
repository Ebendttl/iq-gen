import type { Metadata } from 'next';
import { filmed } from '../../src/film/ready';
import { recordings } from '../../src/recordings';
import { Guide } from '../../src/ui/Guide';
import { guideParts } from '../../src/ui/guideSteps';
import { SiteFooter } from '../../src/ui/SiteFooter';
import { SiteHeader } from '../../src/ui/SiteHeader';
import styles from '../../src/ui/guide.module.css';

export const metadata: Metadata = {
  title: 'Test guide: IQ Gen',
  description: 'Try IQ Gen step by step: what to do, and what you should see if it works.',
};

export default function GuidePage() {
  const parts = guideParts({ run: `/runs/${recordings()[0]!.slug}`, film: filmed });
  const minutes = parts.reduce((sum, p) => sum + p.minutes, 0);
  return (
    <>
      <SiteHeader />
      <main className={styles.guide}>
        <div className={styles.intro}>
          <h1>Test guide</h1>
          <p>
            {parts.flatMap((p) => p.steps).length} short steps, about {minutes} minutes. Each one says what to do and what you should see. Fill in a bubble for each, then copy your results at the end.
            There’s nothing to install and no account to make.
          </p>
        </div>
        <Guide parts={parts} />
      </main>
      <SiteFooter />
    </>
  );
}
