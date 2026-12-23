'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { cardSpot, greetingFor, readMemory, STOPS, TOUR_VERSION, type Greeting, type Memory, type Stop } from './tourStops';

const KEY = 'iq-gen-tour';
const OPEN = 'iq-gen-tour-open';
/** Tells the replay which part of the story to show. */
export const REPLAY_CUE = 'iq-gen-replay';
export type ReplayCue = 'questions' | 'marking' | 'plot';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const load = (): Memory | null => {
  try {
    return readMemory(localStorage.getItem(KEY));
  } catch {
    return null;
  }
};
const save = (memory: Memory) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(memory));
  } catch {
    // Private windows may refuse storage. The tour still works; it just won't be remembered.
  }
};

interface Place {
  target: string;
  /** What to scroll to on a wide screen. */
  scroll: string;
  /** How far into that section, in screens, for the ones that stay pinned while you scroll. */
  at?: number;
  /** Phones: the card takes the top of the screen and the target sits under it. */
  phone?: string;
  cue?: ReplayCue;
}
const PLACES: Record<string, Place> = {
  title: { target: '.namegrid', scroll: 'body' },
  questions: { target: '.rows', scroll: '.stage', cue: 'questions' },
  marking: { target: '.field', scroll: '.stage', cue: 'marking' },
  plot: { target: '.field', scroll: '.stage', cue: 'plot' },
  walls: { target: '.walls__field', phone: '.walls__field, .walls__pick', scroll: '.walls', at: 0.8 },
  left: { target: '.left header', scroll: '.left' },
  tools: { target: '.top', scroll: 'body' },
};
const isPhone = () => innerWidth <= 860 && innerHeight > innerWidth;
const targetsOf = ({ target, phone }: Place) => [...document.querySelectorAll(isPhone() && phone ? phone : target)];

function scrollFor(id: string, card: number): number {
  const { target, scroll, at } = PLACES[id]!;
  const topOf = (el: Element | null) => (el ? el.getBoundingClientRect().top + scrollY : 0);
  if (id === 'tools') return 0;
  if (!isPhone() || at) return scroll === 'body' ? 0 : topOf(document.querySelector(scroll)) + (at ?? 0) * innerHeight;
  const under = topOf(document.querySelector(target)) - card - 36;
  // Any further and the scanner's light would start wiping the sheet being shown.
  const sheet = (document.querySelector('.hero__pin') as HTMLElement).offsetHeight - innerHeight;
  return Math.max(0, id === 'title' ? Math.min(sheet, under) : under);
}

const openTour = () => dispatchEvent(new Event(OPEN));

/** Another way in, for elsewhere on the home page. */
export function TourLink({ children }: { children: ReactNode }) {
  return (
    <button type="button" onClick={openTour}>
      {children}
    </button>
  );
}

/** The header's way in, there for anyone who wants the tour again. */
export function TourButton() {
  return (
    <button type="button" className="top__tour" onClick={openTour}>
      Tour
    </button>
  );
}

export function Tour() {
  const [greeting, setGreeting] = useState<Greeting | null>(null);
  const [tour, setTour] = useState<{ stops: readonly Stop[]; at: number } | null>(null);
  const hole = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const stop = tour?.stops[tour.at];

  const start = useCallback((stops: readonly Stop[], at: number) => {
    setGreeting(null);
    setTour({ stops, at });
  }, []);

  useEffect(() => {
    // Lets the title finish writing itself before asking for attention.
    const wait = setTimeout(() => setGreeting(greetingFor(load())), 4200);
    // Someone who has scrolled on has chosen their own way through. The invitation steps aside until the next visit.
    const leave = () => {
      if (scrollY < innerHeight * 0.6) return;
      clearTimeout(wait);
      setGreeting(null);
      removeEventListener('scroll', leave);
    };
    addEventListener('scroll', leave, { passive: true });
    const open = () => start(STOPS, 0);
    addEventListener(OPEN, open);
    return () => {
      clearTimeout(wait);
      removeEventListener('scroll', leave);
      removeEventListener(OPEN, open);
    };
  }, [start]);

  const close = useCallback(
    (finished: boolean) => {
      if (!tour) return;
      const before = load();
      const whole = tour.stops === STOPS;
      // Someone who has finished once stays finished, wherever they stop the next time.
      const done = finished || !whole || before?.finished === true;
      save({ at: whole ? tour.at : 0, finished: done, declined: false, version: done && (finished || !whole) ? TOUR_VERSION : (before?.version ?? TOUR_VERSION) });
      setTour(null);
      document.querySelector<HTMLElement>('.top__tour')?.focus({ preventScroll: true });
    },
    [tour],
  );
  const go = useCallback((by: number) => setTour((t) => (t ? { ...t, at: Math.max(0, Math.min(t.stops.length - 1, t.at + by)) } : t)), []);

  const decline = () => {
    const before = load();
    save({ at: before?.at ?? 0, finished: before?.finished ?? false, declined: true, version: TOUR_VERSION });
    setGreeting(null);
  };

  const place = useCallback(() => {
    if (!stop || !hole.current || !card.current) return;
    const boxes = targetsOf(PLACES[stop.id]!).map((el) => el.getBoundingClientRect());
    if (!boxes.length) return;
    const found = {
      left: Math.min(...boxes.map((b) => b.left)),
      top: Math.min(...boxes.map((b) => b.top)),
      right: Math.max(...boxes.map((b) => b.right)),
      bottom: Math.max(...boxes.map((b) => b.bottom)),
    };
    const view = { width: document.documentElement.clientWidth, height: innerHeight };
    const left = Math.max(6, found.left - 8);
    const top = Math.max(6, found.top - 8);
    const target = { left, top, width: Math.min(view.width - 6, found.right + 8) - left, height: Math.max(0, Math.min(view.height - 6, found.bottom + 8) - top) };
    Object.assign(hole.current.style, { transform: `translate(${target.left}px, ${target.top}px)`, width: `${target.width}px`, height: `${target.height}px` });
    const spot = cardSpot(target, { width: card.current.offsetWidth, height: card.current.offsetHeight }, view);
    card.current.style.transform = `translate(${spot.left}px, ${spot.top}px)`;
    card.current.dataset.placed = '';
  }, [stop]);

  // Each stop: scroll there, cue the replay, move the light and the card.
  useEffect(() => {
    if (!stop) return;
    const here = PLACES[stop.id]!;
    document.documentElement.dataset.tour = stop.id;
    const { cue } = here;
    window.scrollTo({ top: scrollFor(stop.id, card.current?.offsetHeight ?? 240), behavior: calm() ? 'instant' : 'smooth' });
    if (cue) dispatchEvent(new CustomEvent<ReplayCue>(REPLAY_CUE, { detail: cue }));
    heading.current?.focus({ preventScroll: true });
    place();
    const size = new ResizeObserver(place);
    for (const el of targetsOf(here)) size.observe(el);
    if (card.current) size.observe(card.current);
    addEventListener('scroll', place, { passive: true });
    addEventListener('resize', place);
    return () => {
      delete document.documentElement.dataset.tour;
      size.disconnect();
      removeEventListener('scroll', place);
      removeEventListener('resize', place);
    };
  }, [stop, place]);

  useEffect(() => {
    if (tour?.stops === STOPS) {
      const before = load();
      if (!before?.finished) save({ at: tour.at, finished: false, declined: false, version: TOUR_VERSION });
    }
  }, [tour]);

  useEffect(() => {
    if (!tour) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close(false);
      // Arrow keys belong to the text field and the slider when those have focus.
      else if (document.activeElement instanceof HTMLInputElement) return;
      else if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [tour, close, go]);

  if (tour && stop) {
    const last = tour.at === tour.stops.length - 1;
    return (
      <div className="tour">
        <div className="tour__hole" ref={hole} aria-hidden="true" />
        <div className="tour__card" ref={card} role="dialog" aria-labelledby="tour-title" aria-describedby="tour-body">
          <div className="tour__stops" role="group" aria-label="Stops">
            {tour.stops.map((s, i) => (
              <button key={s.id} type="button" aria-label={`Stop ${i + 1}: ${s.title}`} aria-current={i === tour.at ? 'step' : undefined} data-done={i < tour.at || undefined} onClick={() => setTour({ ...tour, at: i })} />
            ))}
            <button type="button" className="tour__close" aria-label="Close the tour" onClick={() => close(false)}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
          <h2 id="tour-title" ref={heading} tabIndex={-1}>
            <span className="sr">
              Stop {tour.at + 1} of {tour.stops.length}.{' '}
            </span>
            {stop.title}
          </h2>
          <p id="tour-body">{stop.body}</p>
          <div className="tour__go">
            {tour.at > 0 && (
              <button type="button" className="button button--quiet" onClick={() => go(-1)}>
                Back
              </button>
            )}
            <button type="button" className="button" onClick={() => (last ? close(true) : go(1))}>
              {last ? 'Finish' : 'Next'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!greeting) return null;
  return (
    <aside className="invite" aria-label="Tour">
      {greeting.kind === 'new' && (
        <>
          <p>
            <b>First time here?</b> See how it works in {STOPS.length} quick stops, or <Link href="/demo">watch the video</Link>.
          </p>
          <button type="button" className="button" onClick={() => start(STOPS, 0)}>
            Take the tour
          </button>
        </>
      )}
      {greeting.kind === 'resume' && (
        <>
          <p>
            <b>Welcome back.</b> You left the tour at stop {greeting.at + 1} of {STOPS.length}, “{STOPS[greeting.at]!.title}”.
          </p>
          <button type="button" className="button" onClick={() => start(STOPS, greeting.at)}>
            Carry on
          </button>
        </>
      )}
      {greeting.kind === 'news' && (
        <>
          <p>
            <b>Welcome back.</b> New since your last visit: {greeting.stops.map((s) => s.title.toLowerCase()).join(', ')}.
          </p>
          <button type="button" className="button" onClick={() => start(greeting.stops, 0)}>
            Show me
          </button>
        </>
      )}
      <button type="button" className="button button--quiet" onClick={decline}>
        Not now
      </button>
    </aside>
  );
}
