'use client';

import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type { Wall } from '../replay/walls';
import { onTheme } from './theme';
import type { WallColours, WallScene } from './wallScene';

const number = (id: string) => id.slice(1);
const mark = (n: number | null) => (n === null ? 'none' : n.toFixed(1));

const coloursOf = (el: Element): WallColours => {
  const style = getComputedStyle(el);
  const read = (name: string) => style.getPropertyValue(name).trim();
  return { ink: read('--bluff'), light: read('--light'), line: read('--line') };
};

const fate = (w: Wall) => `${w.planted ? 'Planted to fail. ' : ''}${w.out === null ? 'Kept to the end.' : `Out in round ${w.out}.`}`;

/** Pulls the overlapping lines of the plot apart into walls. Scrolling turns them, and so does dragging. */
export function Walls({ walls, sample }: { walls: Wall[]; sample: boolean }) {
  const [chosen, setChosen] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const section = useRef<HTMLElement>(null);
  const field = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<WallScene | null>(null);
  const labels = useRef(new Map<string, HTMLElement>());
  const held = useRef<{ x: number; y: number; id: number } | null>(null);

  useEffect(() => {
    const outer = section.current;
    const box = field.current;
    if (!outer || !box) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let alive = true;
    let stop = () => {};
    // three.js is only fetched once the visitor is getting close.
    const near = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        near.disconnect();
        void import('./wallScene')
          .then(({ createWallScene }) => {
            if (!alive || !canvas.current) return;
            const made = createWallScene(canvas.current, walls, coloursOf(box), still, (key, x, y, seen) => {
              const el = labels.current.get(key);
              if (!el) return;
              el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
              el.style.opacity = seen ? '' : '0';
            });
            scene.current = made;
            const follow = () => {
              const r = outer.getBoundingClientRect();
              made.turn(Math.max(0, Math.min(1, -r.top / (innerHeight * 0.75))));
            };
            const size = new ResizeObserver(() => made.resize(box.clientWidth, box.clientHeight));
            size.observe(box);
            const offTheme = onTheme(() => made.recolour(coloursOf(box)));
            addEventListener('scroll', follow, { passive: true });
            follow();
            stop = () => {
              size.disconnect();
              offTheme();
              removeEventListener('scroll', follow);
              made.destroy();
              scene.current = null;
            };
          })
          .catch(() => alive && setFailed(true));
      },
      { rootMargin: '80% 0px' },
    );
    near.observe(outer);
    return () => {
      alive = false;
      near.disconnect();
      stop();
    };
  }, [walls]);

  useEffect(() => scene.current?.select(chosen), [chosen]);

  const grab = (e: PointerEvent<HTMLDivElement>) => {
    held.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const from = held.current;
    if (!from || from.id !== e.pointerId) return;
    scene.current?.drag(e.clientX - from.x, e.pointerType === 'touch' ? 0 : e.clientY - from.y);
    held.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
  };
  const drop = () => {
    held.current = null;
  };

  const inOrder = [...walls].sort((a, b) => Number(number(a.id)) - Number(number(b.id)));
  const picked = walls.find((w) => w.id === chosen);
  const name = (key: string) => (el: HTMLElement | null) => {
    if (el) labels.current.set(key, el);
    else labels.current.delete(key);
  };

  return (
    <section className="walls" id="walls" ref={section} aria-labelledby="walls-title">
      <div className="walls__pin">
        <div className="walls__words">
          <h2 id="walls-title">A good question is a cliff</h2>
          <p>Each wall is one question in round 1. If it climbs from the bluffers to the people who did the work, the question told them apart.</p>
          <div className="walls__pick" role="group" aria-label="Pick a question">
            {inOrder.map((w) => (
              <button key={w.id} type="button" aria-pressed={chosen === w.id} aria-label={`Question ${number(w.id)}`} data-out={w.out !== null || undefined} onClick={() => setChosen(chosen === w.id ? null : w.id)}>
                {number(w.id)}
              </button>
            ))}
          </div>
          <div className="walls__detail" aria-live="polite">
            {picked ? (
              <>
                <p className="walls__question">{picked.text}</p>
                <p>
                  Bluffers averaged {mark(picked.blufferMean)} out of 10. Everyone else averaged {mark(picked.doerMean)}. {fate(picked)}
                </p>
              </>
            ) : (
              <p className="walls__hint">Pick a number to single out its wall, or drag the walls to turn them.</p>
            )}
          </div>
        </div>
        <div className="walls__field" ref={field} onPointerDown={grab} onPointerMove={move} onPointerUp={drop} onPointerCancel={drop}>
          <canvas ref={canvas} aria-hidden="true" />
          <div className="walls__labels" aria-hidden="true">
            {walls.map((w) => (
              <b key={w.id} ref={name(w.id)} data-out={w.out !== null || undefined} data-off={(chosen !== null && chosen !== w.id) || undefined}>
                {number(w.id)}
              </b>
            ))}
            <span ref={name('bluffers')} className="walls__bluffers">
              Bluffers
            </span>
            <span ref={name('little')}>Did a little</span>
            <span ref={name('all')}>Did it all</span>
          </div>
          {sample && <p className="tag">Sample data, not a result</p>}
          {failed && <p className="walls__failed">This browser can’t draw the 3D view. The same marks are in the table below.</p>}
        </div>
      </div>
      <details className="walls__table">
        <summary>Read the walls as a table</summary>
        <div>
          <table>
            <thead>
              <tr>
                <th scope="col">Question</th>
                <th scope="col">Bluffers’ average</th>
                <th scope="col">Everyone else’s average</th>
                <th scope="col">Chance of telling them apart</th>
                <th scope="col">What happened</th>
              </tr>
            </thead>
            <tbody>
              {inOrder.map((w) => (
                <tr key={w.id}>
                  <th scope="row">
                    {number(w.id)}. {w.text}
                  </th>
                  <td>{mark(w.blufferMean)}</td>
                  <td>{mark(w.doerMean)}</td>
                  <td>
                    {w.separation === null ? 'Not known' : `${w.separation.toFixed(2)} (${w.low.toFixed(2)} to ${w.high.toFixed(2)})`}
                  </td>
                  <td>{fate(w)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
