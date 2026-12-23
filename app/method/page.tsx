import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Method: IQ Gen' };

export default function Method() {
  return (
    <>
      <header className="top">
        <Link className="top__name" href="/">
          IQ Gen
        </Link>
      </header>
      <main className="plain">
        <h1>Method and results</h1>
        <p>Pending. The method is still being checked, so there is nothing to report here yet.</p>
        <Link className="button" href="/">
          Back to the sample run
        </Link>
      </main>
    </>
  );
}
