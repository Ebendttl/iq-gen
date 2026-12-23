'use client';

import { useEffect, useState, type MouseEvent } from 'react';
import { setSound } from './sound';
import { currentTheme, INKS, setTheme, tintBrowser, type Ink, type Theme } from './theme';

const middle = (e: MouseEvent<HTMLElement>) => {
  const r = e.currentTarget.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};

/** Ink colour, paper or scanner view, and sound. */
export function Controls() {
  const [theme, setShown] = useState<Theme>({ ink: 'orange', view: 'paper' });
  const [sound, setSounding] = useState(false);
  useEffect(() => {
    setShown(currentTheme());
    tintBrowser();
  }, []);

  const change = (next: Theme, e: MouseEvent<HTMLElement>) => {
    setShown(next);
    setTheme(next, middle(e));
  };

  /** A phone shows only the next ink, so the pressed dot goes away. Focus moves on to the one that replaces it. */
  const keepFocus = (pressed: HTMLElement) =>
    requestAnimationFrame(() => {
      if (pressed.offsetParent) return;
      const next = [...(pressed.parentElement?.children ?? [])].find((el) => el instanceof HTMLElement && el.offsetParent);
      (next as HTMLElement | undefined)?.focus({ preventScroll: true });
    });

  return (
    <div className="tools">
      <div className="tools__inks" role="group" aria-label="Ink colour">
        {INKS.map((ink: Ink) => (
          <button
            key={ink}
            type="button"
            className="ink"
            data-ink={ink}
            aria-label={`${ink[0]!.toUpperCase()}${ink.slice(1)} ink`}
            title={`${ink[0]!.toUpperCase()}${ink.slice(1)} ink`}
            aria-pressed={theme.ink === ink}
            onClick={(e) => {
              change({ ...theme, ink }, e);
              keepFocus(e.currentTarget);
            }}
          />
        ))}
      </div>
      <button
        type="button"
        className="tool"
        aria-label="Dark scanner view"
        title="Dark scanner view"
        aria-pressed={theme.view === 'scanner'}
        onClick={(e) => change({ ...theme, view: theme.view === 'scanner' ? 'paper' : 'scanner' }, e)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          {theme.view === 'scanner' ? (
            <path d="M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9ZM12 2v2.6M12 19.4V22M2 12h2.6M19.4 12H22M4.9 4.9l1.9 1.9M17.2 17.2l1.9 1.9M4.9 19.1l1.9-1.9M17.2 6.8l1.9-1.9" />
          ) : (
            <path d="M20 14.2A8.4 8.4 0 0 1 9.8 4a8.4 8.4 0 1 0 10.2 10.2Z" />
          )}
        </svg>
      </button>
      <button
        type="button"
        className="tool"
        aria-label="Pencil and scanner sounds"
        title="Pencil and scanner sounds"
        aria-pressed={sound}
        onClick={() => {
          setSounding(!sound);
          void setSound(!sound);
        }}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 9.5v5h3.4L12 18.4V5.6L7.4 9.5Z" />
          {sound ? <path d="M15.4 9a4.2 4.2 0 0 1 0 6M18 6.4a7.9 7.9 0 0 1 0 11.2" /> : <path d="m16 9.6 4.8 4.8M20.8 9.6 16 14.4" />}
        </svg>
      </button>
    </div>
  );
}

/** Names the current ink. All four are in the page and the stylesheet shows one, so it is right before React starts. */
export function InkName({ capital = false }: { capital?: boolean }) {
  return (
    <>
      {INKS.map((ink) => (
        <span key={ink} className="inkname" data-name={ink}>
          {capital ? ink[0]!.toUpperCase() + ink.slice(1) : ink}
        </span>
      ))}
    </>
  );
}
