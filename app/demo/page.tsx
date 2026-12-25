import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { LENGTH } from '../../src/film/plan';
import { filmed } from '../../src/film/ready';
import { Player } from '../../src/ui/Player';
import { SiteFooter } from '../../src/ui/SiteFooter';
import { SiteHeader } from '../../src/ui/SiteHeader';
import styles from './demo.module.css';

export const metadata: Metadata = {
  title: 'IQ Gen: the video',
  description: 'A one-minute film of IQ Gen: a job title goes in, eight questions come out, and the ones that can’t spot a bluffer are struck out.',
};

export default function Demo() {
  return (
    <>
      <SiteHeader here="/demo" />
    <main className={styles.page}>
      <h1 className={styles.title}>IQ Gen in {Math.round(LENGTH)} seconds</h1>
      {filmed ? (
        <Player />
      ) : (
        <div className={styles.soon}>
          <Image src="/demo/poster.jpg" alt="The film’s title card: IQ Gen, interview questions, marked like an exam." width={1920} height={1080} priority />
          <p>The film is still being cut. Until it’s here, the home page has a short guided tour.</p>
          <Link className="button" href="/">
            Go to the home page
          </Link>
        </div>
      )}
      <p className={styles.note}>
        {filmed && 'Filmed from the app itself, before the final runs. '}The candidates are simulated and the numbers in the film are sample data. <Link href="/method#results">The real results are here</Link>.
      </p>
    </main>
      <SiteFooter />
    </>
  );
}
