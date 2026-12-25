import Link from 'next/link';
import { recordings } from '../recordings';
import { STORY } from './story';
import { bubbleSheet } from './wordmark';
import styles from './footer.module.css';

const RX = 0.4;
const RY = 0.25;
/** Bubbles are wider than tall, so rows sit closer together than columns. */
const ROW = 0.62;

/** The foot of the answer sheet: the name, spelled the way the form spells a job title. */
function Wordmark({ lines, className }: { lines: string[]; className?: string }) {
  const { columns, rows, marks } = bubbleSheet(lines);
  const y = (r: number) => (r + 0.5) * ROW;
  const filled = marks
    // A hand never fills two bubbles quite alike.
    .map(([c, r]) => {
      const off = (((c * 73 + r * 151) % 97) / 97 - 0.5) * 0.05;
      const rx = RX + 0.015 + off / 2;
      return `M${(c + 0.5 - rx).toFixed(3)} ${(y(r) + off).toFixed(3)}a${rx.toFixed(3)} ${RY + 0.012} ${(off * 200).toFixed(1)} 1 0 ${(2 * rx).toFixed(3)} 0a${rx.toFixed(3)} ${RY + 0.012} ${(off * 200).toFixed(1)} 1 0 ${(-2 * rx).toFixed(3)} 0`;
    })
    .join('');
  const id = `bubble-${columns}`;
  return (
    <svg className={`${styles.mark} ${className ?? ''}`} viewBox={`0 0 ${columns} ${(rows * ROW).toFixed(2)}`} aria-hidden="true">
      <defs>
        <pattern id={id} width="1" height={ROW} patternUnits="userSpaceOnUse">
          <ellipse className={styles.hole} cx="0.5" cy={ROW / 2} rx={RX} ry={RY} />
        </pattern>
      </defs>
      <g className={styles.print}>
        <rect width={columns} height={rows * ROW} fill={`url(#${id})`} />
        {Array.from({ length: rows }, (_, r) => (
          <text key={r} y={y(r) + 0.125} x={Array.from({ length: columns }, (_, c) => c + 0.5).join(' ')}>
            {String.fromCharCode(65 + r).repeat(columns)}
          </text>
        ))}
      </g>
      <path className={styles.filled} d={filled} />
    </svg>
  );
}

/** On every page: where everything is, what the numbers are not, and who made it. */
export function SiteFooter({ home = false }: { home?: boolean }) {
  const run = recordings()[0]!;
  return (
    <footer className={styles.foot}>
      <div className={styles.words}>
        <div className={styles.about}>
          <p className={styles.name}>IQ Gen</p>
          <p>Writes interview questions, then finds out which ones a bluffer can’t get past.</p>
        </div>
        <nav className={styles.list} aria-label="Pages">
          <h2>Pages</h2>
          <ul>
            <li>
              <Link href="/">Home</Link>
            </li>
            <li>
              <Link href={`/runs/${run.slug}`}>{run.kind === 'sample' ? 'Sample run' : 'A recorded run'}</Link>
            </li>
            <li>
              <Link href="/method">Method and results</Link>
            </li>
            <li>
              <Link href="/demo">Video</Link>
            </li>
            <li>
              <Link href="/guide">Test guide</Link>
            </li>
          </ul>
        </nav>
        <nav className={styles.list} aria-label="Parts of the story">
          <h2>The story</h2>
          <ul>
            {STORY.filter((s) => s.id !== 'next').map((s) => (
              <li key={s.id}>{home ? <a href={`#${s.id}`}>{s.name}</a> : <Link href={`/#${s.id}`}>{s.name}</Link>}</li>
            ))}
          </ul>
        </nav>
        <div className={styles.small}>
          <h2>Small print</h2>
          <p>The candidates are simulated. This is not validated hiring science, and IQ Gen never scores real applicants.</p>
          <p>No cookies and no tracking. Your ink colour, tour and test guide answers are kept on this device.</p>
        </div>
      </div>
      <Wordmark lines={['IQ GEN']} className={styles.wide} />
      <Wordmark lines={['IQ', 'GEN']} className={styles.tall} />
      <div className={styles.end}>
        <p>
          © 2026{' '}
          <a href="https://akinseinde.tech" rel="author">
            Ebenezer Akinseinde
          </a>
        </p>
        <a href="#top">Back to the top</a>
      </div>
    </footer>
  );
}
