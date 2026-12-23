'use client';

import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { NONE_SCANNED } from './bubbles';
import { Controls, InkName } from './Controls';
import { NameGrid, type ScanLight } from './NameGrid';
import { scannerHum } from './sound';
import { TourButton } from './Tour';

/** Screens of scrolling the light takes to cross the sheet. The rest of the pin is for reading. */
const SWEEP = 0.8;

/**
 * An answer sheet in orange ink. Scrolling runs a scanner's light up it: real
 * forms use an ink the scanner cannot see, so the print goes and the marks stay.
 */
export function Hero({ role }: { role: string }) {
  const hero = useRef<HTMLElement>(null);
  const pin = useRef<HTMLDivElement>(null);
  const pencil = useRef<HTMLCanvasElement>(null);
  const light = useRef<ScanLight>({ y: NONE_SCANNED, moved: null });

  useEffect(() => {
    const outer = hero.current;
    const sheet = pin.current;
    if (!outer || !sheet || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let frame = 0;
    let before = 0;
    const update = () => {
      frame = 0;
      const screen = window.innerHeight;
      const { height } = sheet.getBoundingClientRect();
      // A sheet taller than the screen pins by its bottom edge, so all of it is seen first.
      const top = Math.min(0, screen - height);
      sheet.style.setProperty('--pin', `${top}px`);
      const travelled = (top - outer.getBoundingClientRect().top) / (screen * SWEEP);
      const p = Math.max(0, Math.min(1, travelled));
      if (p !== before) scannerHum(Math.abs(p - before) * 14);
      before = p;
      const line = height - p * (Math.min(height, screen) + 60);
      sheet.style.setProperty('--line', `${line}px`);
      sheet.dataset.scan = p <= 0 ? 'before' : p >= 1 ? 'after' : 'during';
      const y = p <= 0 ? NONE_SCANNED : sheet.getBoundingClientRect().top + line;
      if (y !== light.current.y) {
        light.current.y = y;
        light.current.moved?.();
      }
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    addEventListener('scroll', schedule, { passive: true });
    addEventListener('resize', schedule);
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener('scroll', schedule);
      removeEventListener('resize', schedule);
    };
  }, []);

  return (
    <section className="hero" id="top" ref={hero} aria-labelledby="title">
      <div className="hero__pin" ref={pin} data-scan="before">
        <div className="hero__words">
          <header className="top">
            <Link className="top__name" href="/">
              IQ Gen
            </Link>
            <Controls />
            <nav aria-label="Site">
              <TourButton />
              <Link className="top__wide" href="/method">
                Method
              </Link>
              <Link href="/demo">Video</Link>
            </nav>
          </header>
          <h1 id="title">Interview questions, marked like an exam</h1>
          <div className="hero__intro">
            <p>
              IQ Gen writes eight questions for a job, then puts them to simulated candidates. Some have done the work. Some only sound like it. Questions
              that can’t tell them apart are struck out.
            </p>
            <div className="hero__go">
              <a className="button" href="#run">
                Watch a sample run
              </a>
              <p>
                <Link href="/method">Still being tested.</Link> No results are published yet, and you can’t start your own run yet.
              </p>
            </div>
          </div>
        </div>
        <NameGrid initial={role} light={light} pencilCanvas={pencil} />
        <div className="scan">
          <div className="scan__words">
            <p className="scan__big">The scanner can’t see <InkName />. Only the marks are left.</p>
            <p>The marker here is just as blind. It scores each answer without knowing who gave it, or which questions were planted to fail.</p>
          </div>
        </div>
        <div className="lamp" aria-hidden="true" />
        <canvas className="pencil" ref={pencil} aria-hidden="true" />
      </div>
    </section>
  );
}
