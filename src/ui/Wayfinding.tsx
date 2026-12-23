'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { STORY } from './story';
import styles from './wayfinding.module.css';

/**
 * How to get around once the first screen has gone. Wide screens get a timing
 * track, the column of ticks a real answer sheet carries down its edge. Small
 * ones have no edge to spare, so scrolling back up brings a bar instead.
 */
export function Wayfinding() {
  const [here, setHere] = useState(0);
  const [bar, setBar] = useState(false);

  useEffect(() => {
    const parts = STORY.map(({ id }) => document.getElementById(id));
    const middle = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setHere(parts.indexOf(e.target as HTMLElement));
      },
      { rootMargin: '-50% 0px -50% 0px' },
    );
    for (const part of parts) if (part) middle.observe(part);

    let from = scrollY;
    const follow = () => {
      const moved = scrollY - from;
      // Small wobbles of a thumb are not a change of mind.
      if (Math.abs(moved) < 12) return;
      from = scrollY;
      setBar(moved < 0 && scrollY > (parts[0]?.offsetHeight ?? 0));
    };
    addEventListener('scroll', follow, { passive: true });
    return () => {
      middle.disconnect();
      removeEventListener('scroll', follow);
    };
  }, []);

  return (
    <>
      <nav className={styles.track} aria-label="Parts of this page" data-on={here > 0 || undefined}>
        {STORY.map((s, i) => (
          <a key={s.id} href={`#${s.id}`} aria-current={i === here ? 'location' : undefined}>
            <span>{s.name}</span>
          </a>
        ))}
      </nav>
      <div className={styles.bar} data-on={bar || undefined}>
        <a className="top__name" href="#top">
          IQ Gen
        </a>
        <nav aria-label="Site shortcuts">
          <Link href="/method">Method</Link>
          <Link href="/demo">Video</Link>
        </nav>
      </div>
    </>
  );
}
