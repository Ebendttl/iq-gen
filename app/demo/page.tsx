import { existsSync } from 'node:fs';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { LENGTH } from '../../src/film/plan';
import { Player } from '../../src/ui/Player';
import { SiteHeader } from '../../src/ui/SiteHeader';
import styles from './demo.module.css';

export const metadata: Metadata = {
  title: 'IQ Gen: the video',
  description: 'A one-minute film of IQ Gen: a job title goes in, eight questions come out, and the ones that can’t spot a bluffer are struck out.',
};

/** Looked up while building. The page says so when the film isn't there yet. */
const filmed = existsSync('public/demo/iq-gen-1080p.mp4');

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
        {filmed && 'Filmed from the app itself. '}The candidates are simulated and the numbers are sample data, not a result: <Link href="/method">the method is still being tested</Link>.
      </p>
    </main>
    </>
  );
}
