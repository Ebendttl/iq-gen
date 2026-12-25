'use client';

import { useCallback, useEffect, useRef, useState, type MouseEvent, type RefObject } from 'react';
import { createPainter, NONE_SCANNED, paletteFrom, type Bubble, type BubblePainter } from './bubbles';
import { Dictate } from './Dictate';
import type { Pencil, Stroke } from './pencil';
import { cleanRole, ROLE_LENGTH } from './role';
import { scratch } from './sound';
import { onTheme } from './theme';

const LETTERS = 26;
const SCRIBBLE = 260;
/** Between letters while the pencil writes a whole title. */
const STAGGER = 95;
/** The first title waits this long for the 3D pencil, then writes itself without one. */
const PENCIL_WAIT = 1600;

const letterOf = (char: string | undefined): number => {
  const code = char ? char.toUpperCase().charCodeAt(0) - 65 : -1;
  return code >= 0 && code < LETTERS ? code : -1;
};

const seedOf = (column: number, row: number) => ((column * 73 + row * 151) % 97) / 97;

const pencilColours = (el: Element): [string, string] => {
  const style = getComputedStyle(el);
  return [style.getPropertyValue('--pencil').trim(), style.getPropertyValue('--pencil-print').trim()];
};

/** Where the scanner's light is, in window coordinates, and a way to hear that it moved. */
export interface ScanLight {
  y: number;
  moved: (() => void) | null;
}

/**
 * The name grid of the answer sheet. The boxes along the top are a real text
 * field; the bubbles under it repeat what the field says. A bubble can also be
 * clicked, which types its letter into the field.
 */
export function NameGrid({ initial, light, pencilCanvas }: { initial: string; light: RefObject<ScanLight>; pencilCanvas: RefObject<HTMLCanvasElement | null> }) {
  const [role, setRole] = useState(initial);
  const field = useRef<HTMLInputElement>(null);
  const well = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const painter = useRef<BubblePainter | null>(null);
  /** When each column's bubble began to be filled, and the letter it replaced. */
  const marks = useRef<{ letter: number; since: number; heard?: boolean }[]>([]);
  const pencil = useRef<Pencil | null>(null);
  const started = useRef(false);
  /** The bubble under the pointer, which a click would fill. */
  const under = useRef<{ column: number; letter: number } | null>(null);
  const length = useRef(initial.length);
  const pitch = useRef(1);
  const frame = useRef(0);
  const still = useRef(false);

  const paint = useCallback(() => {
    frame.current = 0;
    const box = well.current;
    const input = field.current;
    if (!box || !input || !painter.current) return;
    const { clientWidth: width, clientHeight: height } = box;
    const row = height / LETTERS;
    const ry = Math.min(row * 0.42, pitch.current * 0.42);
    const rx = Math.min(pitch.current * 0.43, ry * 1.5);
    const now = performance.now();
    const bubbles: Bubble[] = [];
    let moving = false;
    for (let c = 0; c < ROLE_LENGTH; c++) {
      const x = (c + 0.5) * pitch.current - input.scrollLeft;
      if (x < 0 || x > width) continue;
      const mark = marks.current[c];
      for (let r = 0; r < LETTERS; r++) {
        const on = mark?.letter === r;
        const drawn = !on ? 0 : still.current ? 1 : Math.max(0, Math.min(1, (now - mark.since) / SCRIBBLE));
        if (on && drawn < 1 && mark.since !== Infinity) moving = true;
        if (on && drawn > 0 && !mark.heard) {
          mark.heard = true;
          scratch();
        }
        const hint = !on && under.current?.column === c && under.current.letter === r;
        bubbles.push({ x, y: (r + 0.5) * row, rx, ry, ring: 1, fill: on ? 0.96 : hint ? 0.22 : 0, drawn: hint ? 1 : drawn, letter: r, seed: seedOf(c, r), dashed: 0, tint: 0 });
      }
    }
    const lit = light.current.y;
    painter.current.paint(bubbles, lit === NONE_SCANNED ? lit : lit - box.getBoundingClientRect().top);
    if (moving) frame.current = requestAnimationFrame(paint);
  }, [light]);

  const schedule = useCallback(() => {
    if (!frame.current) frame.current = requestAnimationFrame(paint);
  }, [paint]);

  /** Where a bubble is on the whole sheet, which is what the pencil draws over. */
  const spot = useCallback((column: number, row: number) => {
    const box = well.current!.getBoundingClientRect();
    const sheet = pencilCanvas.current!.getBoundingClientRect();
    return {
      x: box.left - sheet.left + (column + 0.5) * pitch.current - (field.current?.scrollLeft ?? 0),
      y: box.top - sheet.top + ((row + 0.5) * box.height) / LETTERS,
    };
  }, [pencilCanvas]);

  const settle = useCallback(() => {
    if (pencil.current) pencil.current.rest(spot(Math.min(ROLE_LENGTH - 1, length.current + 1), 15));
  }, [spot]);

  const measure = useCallback(() => {
    const box = well.current;
    if (!box) return;
    // The field scrolls by itself once the role is wider than a phone; the grid follows it.
    const columns = parseInt(getComputedStyle(box).getPropertyValue('--columns'), 10) || ROLE_LENGTH;
    pitch.current = box.clientWidth / columns;
    painter.current?.resize(box.clientWidth, box.clientHeight);
    const sheet = pencilCanvas.current;
    if (pencil.current && sheet) {
      pencil.current.resize(sheet.clientWidth, sheet.clientHeight);
      settle();
    }
    schedule();
  }, [schedule, settle, pencilCanvas]);

  useEffect(() => {
    still.current = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const linked = new URLSearchParams(window.location.search).get('role');
    if (linked) setRole(cleanRole(linked) || initial);
    let alive = true;
    const where = light.current;
    const observer = new ResizeObserver(measure);
    // The printed letters are drawn from the page font, so wait for it.
    void document.fonts.ready.then(() => {
      if (!alive || !canvas.current || !well.current) return;
      painter.current = createPainter(canvas.current, paletteFrom(well.current));
      observer.observe(well.current);
      where.moved = () => {
        pencil.current?.away(where.y !== NONE_SCANNED);
        schedule();
      };
      measure();
    });
    const offTheme = onTheme(() => {
      if (!well.current) return;
      painter.current?.recolour(paletteFrom(well.current));
      paint();
      const [body, print] = pencilColours(well.current);
      pencil.current?.recolour(body, print);
    });

    /** Writes the first title, with the pencil if it came in time. */
    const begin = () => {
      if (started.current || !alive) return;
      started.current = true;
      const now = performance.now() + 250;
      const strokes: Stroke[] = [];
      marks.current.forEach((mark, c) => {
        if (mark.letter < 0) return;
        mark.since = now + strokes.length * STAGGER;
        if (pencil.current) strokes.push({ ...spot(c, mark.letter), at: mark.since });
      });
      pencil.current?.write(strokes);
      schedule();
    };
    // A pencil needs a pointer to follow and room to move, so phones and reduced motion go without.
    const wanted = !still.current && matchMedia('(min-width: 861px) and (min-height: 480px) and (hover: hover) and (pointer: fine)').matches && !new URLSearchParams(window.location.search).has('nowebgl');
    const wait = setTimeout(begin, wanted ? PENCIL_WAIT : 100);
    if (wanted) {
      void Promise.all([import('./pencil'), document.fonts.ready])
        .then(([{ createPencil }]) => {
          if (!alive || !pencilCanvas.current || !well.current) return;
          pencil.current = createPencil(pencilCanvas.current, ...pencilColours(well.current));
          well.current.dataset.pencil = '';
          pencil.current.away(where.y !== NONE_SCANNED);
          measure();
          begin();
        })
        .catch((error: unknown) => {
          console.warn('No 3D pencil here; the sheet works without it.', error);
          begin();
        });
    }
    return () => {
      alive = false;
      clearTimeout(wait);
      offTheme();
      pencil.current?.destroy();
      pencil.current = null;
      where.moved = null;
      observer.disconnect();
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      painter.current?.destroy();
      painter.current = null;
    };
  }, [initial, light, measure, schedule, paint, spot, pencilCanvas]);

  useEffect(() => {
    const now = performance.now();
    const strokes: Stroke[] = [];
    marks.current = Array.from({ length: ROLE_LENGTH }, (_, c) => {
      const letter = letterOf(role[c]);
      const before = marks.current[c];
      if (before && before.letter === letter) return before;
      if (letter < 0 || !started.current) return { letter, since: Infinity };
      // One typed letter fills at once; a pasted or spoken title is written out.
      const since = now + strokes.length * STAGGER;
      strokes.push(pencil.current ? { ...spot(c, letter), at: since } : { x: 0, y: 0, at: since });
      return { letter, since };
    });
    length.current = role.length;
    pencil.current?.write(strokes);
    settle();
    schedule();
  }, [role, schedule, settle, spot]);

  const bubbleAt = (e: MouseEvent<HTMLDivElement>) => {
    const bounds = e.currentTarget.getBoundingClientRect();
    const column = Math.floor((e.clientX - bounds.left + (field.current?.scrollLeft ?? 0)) / pitch.current);
    const letter = Math.floor(((e.clientY - bounds.top) / bounds.height) * LETTERS);
    // Letters go in one after another, so only the next empty column can be started.
    return column > role.length || column >= ROLE_LENGTH || letter < 0 || letter >= LETTERS ? null : { column, letter };
  };
  const fill = (e: MouseEvent<HTMLDivElement>) => {
    const at = bubbleAt(e);
    if (at) setRole(cleanRole(role.slice(0, at.column) + String.fromCharCode(97 + at.letter) + role.slice(at.column + 1)));
  };
  const hover = (e: MouseEvent<HTMLDivElement>) => {
    if (!pencil.current) return;
    const at = bubbleAt(e);
    if (at?.column !== under.current?.column || at?.letter !== under.current?.letter) {
      under.current = at;
      schedule();
    }
    const sheet = pencilCanvas.current!.getBoundingClientRect();
    pencil.current.follow({ x: e.clientX - sheet.left, y: e.clientY - sheet.top });
  };
  const leave = () => {
    under.current = null;
    pencil.current?.follow(null);
    schedule();
  };

  return (
    <div className="namegrid">
      <div className="namegrid__label">
        <label htmlFor="role">Job title</label>
        <span data-changed={role.trim().toLowerCase() !== initial.toLowerCase() || undefined} role="status">
          {role.trim().toLowerCase() === initial.toLowerCase() ? 'Type it, or fill in the bubbles.' : 'The recorded run below won’t change.'}
        </span>
        <Dictate onHeard={(said) => setRole(cleanRole(said))} />
      </div>
      <div className="namegrid__boxes">
        <input
          ref={field}
          id="role"
          name="role"
          type="text"
          value={role}
          maxLength={ROLE_LENGTH}
          autoComplete="organization-title"
          autoCapitalize="characters"
          spellCheck={false}
          onChange={(e) => setRole(cleanRole(e.target.value))}
          onScroll={schedule}
          onKeyUp={schedule}
          onFocus={(e) => e.target.select()}
        />
      </div>
      <div className="namegrid__well" ref={well} aria-hidden="true" onClick={fill} onMouseMove={hover} onMouseLeave={leave}>
        <canvas ref={canvas} />
      </div>
    </div>
  );
}
