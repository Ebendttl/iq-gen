'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPainter, paletteFrom, type Bubble, type BubblePainter } from './bubbles';
import { cleanRole, ROLE_LENGTH } from './role';

const LETTERS = 26;
const SCRIBBLE = 260;

const letterOf = (char: string | undefined): number => {
  const code = char ? char.toUpperCase().charCodeAt(0) - 65 : -1;
  return code >= 0 && code < LETTERS ? code : -1;
};

const seedOf = (column: number, row: number) => ((column * 73 + row * 151) % 97) / 97;

/**
 * The name grid of the answer sheet. The boxes along the top are a real text
 * field; the bubbles under it only repeat what the field says.
 */
export function NameGrid({ initial }: { initial: string }) {
  const [role, setRole] = useState(initial);
  const field = useRef<HTMLInputElement>(null);
  const well = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const painter = useRef<BubblePainter | null>(null);
  /** When each column's bubble began to be filled, and the letter it replaced. */
  const marks = useRef<{ letter: number; since: number }[]>([]);
  const frame = useRef(0);
  const still = useRef(false);

  const paint = useCallback(() => {
    frame.current = 0;
    const box = well.current;
    const input = field.current;
    if (!box || !input || !painter.current) return;
    const { clientWidth: width, clientHeight: height } = box;
    const pitch = parseFloat(getComputedStyle(input).getPropertyValue('--pitch-px')) || width / ROLE_LENGTH;
    const row = height / LETTERS;
    const rx = Math.min(pitch * 0.42, 9);
    const ry = Math.min(row * 0.4, 8.5);
    const now = performance.now();
    const bubbles: Bubble[] = [];
    let moving = false;
    for (let c = 0; c < ROLE_LENGTH; c++) {
      const x = (c + 0.5) * pitch - input.scrollLeft;
      if (x < -pitch || x > width + pitch) continue;
      const mark = marks.current[c];
      for (let r = 0; r < LETTERS; r++) {
        const on = mark?.letter === r;
        const drawn = !on ? 0 : still.current ? 1 : Math.max(0, Math.min(1, (now - mark.since) / SCRIBBLE));
        if (on && drawn < 1) moving = true;
        bubbles.push({ x, y: (r + 0.5) * row, rx, ry, ring: 0.62, fill: on ? 0.94 : 0, drawn, letter: r, seed: seedOf(c, r), dashed: 0 });
      }
    }
    painter.current.paint(bubbles);
    if (moving) frame.current = requestAnimationFrame(paint);
  }, []);

  const schedule = useCallback(() => {
    if (!frame.current) frame.current = requestAnimationFrame(paint);
  }, [paint]);

  const measure = useCallback(() => {
    const box = well.current;
    const input = field.current;
    if (!box || !input) return;
    // The field scrolls by itself once the role is wider than a phone; the grid follows it.
    const columns = parseInt(getComputedStyle(box).getPropertyValue('--columns'), 10) || ROLE_LENGTH;
    input.style.setProperty('--pitch-px', String(box.clientWidth / columns));
    painter.current?.resize(box.clientWidth, box.clientHeight);
    schedule();
  }, [schedule]);

  useEffect(() => {
    still.current = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const linked = new URLSearchParams(window.location.search).get('role');
    if (linked) setRole(cleanRole(linked) || initial);
    let alive = true;
    const observer = new ResizeObserver(measure);
    // The printed letters are drawn from the page font, so wait for it.
    void document.fonts.ready.then(() => {
      if (!alive || !canvas.current || !well.current) return;
      painter.current = createPainter(canvas.current, paletteFrom(well.current));
      observer.observe(well.current);
      measure();
    });
    return () => {
      alive = false;
      observer.disconnect();
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      painter.current?.destroy();
      painter.current = null;
    };
  }, [initial, measure]);

  useEffect(() => {
    const now = performance.now();
    const first = marks.current.length === 0;
    marks.current = Array.from({ length: ROLE_LENGTH }, (_, c) => {
      const letter = letterOf(role[c]);
      const before = marks.current[c];
      return before && before.letter === letter ? before : { letter, since: now + (first ? 350 + c * 55 : 0) };
    });
    schedule();
  }, [role, schedule]);

  return (
    <div className="namegrid">
      <label className="namegrid__label" htmlFor="role">
        Job title <span>Print one letter in each box.</span>
      </label>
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
      <div className="namegrid__well" ref={well} aria-hidden="true">
        <canvas ref={canvas} />
      </div>
    </div>
  );
}
