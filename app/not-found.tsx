import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '../src/ui/SiteFooter';
import { SiteHeader } from '../src/ui/SiteHeader';
import styles from '../src/ui/pages.module.css';

export const metadata: Metadata = { title: 'Page not found: IQ Gen' };

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main className={styles.lost}>
        <h1>That page isn’t here</h1>
        <p>The link may be old, or missing a letter.</p>
        <Link className="button" href="/">
          Go to the home page
        </Link>
      </main>
      <SiteFooter />
    </>
  );
}
