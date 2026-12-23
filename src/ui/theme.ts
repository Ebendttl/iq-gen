/** Colours real answer sheets are printed in, because the scanner's light hides them. */
export const INKS = ['orange', 'green', 'blue', 'yellow'] as const;
export type Ink = (typeof INKS)[number];

/** `paper` is the printed form. `scanner` is the dark view, as the machine sees it. */
export type View = 'paper' | 'scanner';

export interface Theme {
  ink: Ink;
  view: View;
}

const KEY = 'iq-gen-theme';
const CHANGED = 'iq-gen-theme';

export function currentTheme(): Theme {
  const { ink, view } = document.documentElement.dataset;
  return { ink: INKS.find((i) => i === ink) ?? 'orange', view: view === 'scanner' ? 'scanner' : 'paper' };
}

/** Phones tint the browser's own bar to match the sheet. */
export function tintBrowser(): void {
  const sheet = getComputedStyle(document.body).getPropertyValue('--sheet').trim();
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', sheet);
}

/** Changes the page's colours, spreading out from where the visitor clicked. */
export function setTheme(next: Theme, from: { x: number; y: number }): void {
  const root = document.documentElement;
  const apply = () => {
    root.dataset.ink = next.ink;
    root.dataset.view = next.view;
    tintBrowser();
    // Canvases listen and repaint before the browser takes its picture of the new page.
    dispatchEvent(new Event(CHANGED));
  };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Private windows may refuse storage. The theme still changes for this visit.
  }
  if (!('startViewTransition' in document) || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    apply();
    return;
  }
  const reach = Math.hypot(Math.max(from.x, innerWidth - from.x), Math.max(from.y, innerHeight - from.y));
  root.style.setProperty('--from-x', `${from.x}px`);
  root.style.setProperty('--from-y', `${from.y}px`);
  root.style.setProperty('--reach', `${reach}px`);
  document.startViewTransition(apply);
}

export function onTheme(listener: () => void): () => void {
  addEventListener(CHANGED, listener);
  return () => removeEventListener(CHANGED, listener);
}

/** Runs in <head>, so a returning visitor never sees the wrong colours first. */
export const THEME_SCRIPT = `try{var t=JSON.parse(localStorage.getItem('${KEY}')||'{}'),d=document.documentElement.dataset;if(${JSON.stringify(INKS)}.indexOf(t.ink)>=0)d.ink=t.ink;if(t.view==='scanner')d.view='scanner'}catch(e){}`;
