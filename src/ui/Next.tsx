import Link from 'next/link';
import type { ReactNode } from 'react';
import { TourLink } from './Tour';
import { STOPS } from './tourStops';
import styles from './next.module.css';

/** The oval beside a choice. Pencil goes in when it is pointed at, focused or pressed. */
const Bubble = ({ letter }: { letter: string }) => (
  <svg className={styles.bubble} viewBox="0 0 60 40" aria-hidden="true">
    <ellipse cx="30" cy="20" rx="27" ry="17" />
    <text x="30" y="26.5">
      {letter}
    </text>
    <path pathLength={1} d="M7 24 16 9 13 31 25 5 21 35 34 4 30 36 43 6 39 34 51 10 48 30 54 18" />
  </svg>
);

/** The page asked about eight questions. The ninth is for the visitor. */
export function Next({ run, answers, film }: { run: string; answers: number; film: string | null }) {
  const choices: { name: string; note: string; wrap: (inside: ReactNode) => ReactNode }[] = [
    { name: 'Read every answer', note: `All ${answers} of them, with each mark and the words it rests on.`, wrap: (x) => <Link href={run}>{x}</Link> },
    ...(film ? [{ name: 'Watch the video', note: film, wrap: (x: ReactNode) => <Link href="/demo">{x}</Link> }] : []),
    { name: 'Check the method', note: 'What would prove it wrong, and what it can’t tell you.', wrap: (x) => <Link href="/method">{x}</Link> },
    { name: 'Take the tour', note: `Back to the top, then ${STOPS.length} short stops through this page.`, wrap: (x) => <TourLink>{x}</TourLink> },
  ];
  return (
    <section className={styles.next} id="next" aria-labelledby="next-title">
      <p className={styles.number} aria-hidden="true">
        9
      </p>
      <h2 id="next-title">What would you like to do next?</h2>
      <ol className={styles.choices}>
        {choices.map((c, i) => (
          <li key={c.name}>
            {c.wrap(
              <>
                <Bubble letter={String.fromCharCode(65 + i)} />
                <span>
                  <b>{c.name}</b>
                  <span>{c.note}</span>
                </span>
              </>,
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
