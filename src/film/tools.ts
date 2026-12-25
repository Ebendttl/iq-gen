/** Small pieces every shot uses. Everything takes a time and gives the same picture for it. */
export const clamp = (t: number, low = 0, high = 1): number => Math.max(low, Math.min(high, t));
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
/** How far `t` is between two times, 0 to 1. */
export const span = (t: number, from: number, to: number): number => clamp((t - from) / (to - from));
export const outExpo = (t: number): number => (t >= 1 ? 1 : 1 - 2 ** (-10 * t));
export const inOut = (t: number): number => (t < 0.5 ? 16 * t ** 5 : 1 - (-2 * t + 2) ** 5 / 2);
export const soft = (t: number): number => t * t * (3 - 2 * t);
export const inCubic = (t: number): number => t * t * t;

export function make<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', parent?: HTMLElement, text?: string): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  parent?.append(el);
  return el;
}

export interface Line {
  el: HTMLElement;
  /** Rises word by word from `from`; leaves the same way from `to`. */
  at(t: number, from: number, to?: number): void;
}

/** A line of large type whose words rise into place from behind an edge. */
export function line(parent: HTMLElement, className: string, text: string): Line {
  const el = make('p', `type ${className}`, parent);
  const words = text.split(' ').map((word) => {
    const hold = make('span', 'word', el);
    return make('span', '', hold, word);
  });
  return {
    el,
    at(t, from, to = Infinity) {
      el.style.visibility = t < from || t > to + 0.6 ? 'hidden' : 'visible';
      words.forEach((word, i) => {
        const up = outExpo(span(t, from + i * 0.07, from + i * 0.07 + 0.75));
        const off = inCubic(span(t, to + i * 0.03, to + i * 0.03 + 0.32));
        word.style.transform = `translateY(${(1 - up) * 112 - off * 112}%) rotate(${(1 - up) * 5}deg)`;
      });
    },
  };
}

/** The real app in a frame of its own, driven from outside. */
export interface Plate {
  frame: HTMLIFrameElement;
  win(): Window;
  find(selector: string): HTMLElement;
  theme(ink: string, view: 'paper' | 'scanner'): void;
  title(text: string): void;
  replay(seconds: number): void;
  scrollTo(top: number): void;
  topOf(selector: string): number;
}

export function plate(parent: HTMLElement, width: number, height: number, query = ''): Plate {
  const frame = make('iframe', 'plate', parent);
  frame.width = String(width);
  frame.height = String(height);
  frame.src = `/${query}`;
  // Ways to get around the page are for visitors, not for the camera.
  frame.addEventListener('load', () => {
    const style = frame.contentDocument!.createElement('style');
    style.textContent = 'nav[aria-label="Parts of this page"], div:has(> nav[aria-label="Site shortcuts"]) { display: none !important }';
    frame.contentDocument!.head.append(style);
  });
  const win = () => frame.contentWindow!;
  const find = (selector: string) => win().document.querySelector<HTMLElement>(selector)!;
  const type = (el: HTMLElement, value: string) => {
    const proto = (win() as unknown as { HTMLInputElement: typeof HTMLInputElement }).HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value);
    el.dispatchEvent(new (win() as unknown as { Event: typeof Event }).Event('input', { bubbles: true }));
  };
  return {
    frame,
    win,
    find,
    theme(ink, view) {
      Object.assign(win().document.documentElement.dataset, { ink, view });
      win().dispatchEvent(new (win() as unknown as { Event: typeof Event }).Event('iq-gen-theme'));
    },
    title: (text) => type(find('#role'), text),
    replay: (seconds) => type(find('.controls input'), seconds.toFixed(3)),
    scrollTo: (top) => win().scrollTo({ top, behavior: 'instant' }),
    topOf: (selector) => find(selector).getBoundingClientRect().top + win().scrollY,
  };
}
