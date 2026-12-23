import Link from 'next/link';
import styles from './pages.module.css';

const PLACES = [
  { href: '/', name: 'Home' },
  { href: '/demo', name: 'Video' },
  { href: '/method', name: 'Method' },
] as const;

/** The bar on every page but the home page, which has its own. */
export function SiteHeader({ here }: { here?: '/demo' | '/method' }) {
  return (
    <header className={styles.bar} id="top">
      <Link className="top__name" href="/">
        IQ Gen
      </Link>
      <nav aria-label="Site">
        {PLACES.map((p) => (
          <Link key={p.href} href={p.href} aria-current={p.href === here ? 'page' : undefined}>
            {p.name}
          </Link>
        ))}
      </nav>
    </header>
  );
}
