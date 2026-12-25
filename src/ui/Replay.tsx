'use client';

import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { RunEvent } from '../engine/events';
import type { RunState } from '../engine/reducer';
import { buildTimeline, PACE, plotAt, stateAt, stops, type Moment, type Timeline } from '../replay/timeline';
import { ALL_SCANNED, createPainter, paletteFrom, strength, type Bubble, type BubblePainter } from './bubbles';
import { InkName } from './Controls';
import { scratch } from './sound';
import { onTheme } from './theme';
import { REPLAY_CUE, type ReplayCue } from './Tour';
import { curves, plotFrame, plotX, plotY, settle, spread, type Curve, type PlotFrame, type Point } from './plot';

interface Props {
  events: RunEvent[];
  notice: string;
  /** Keeps a label on the replay itself while it shows sample data. */
  sample: boolean;
}

/** Which part of the story is on screen. Changes a few times a round, unlike the clock. */
interface Scene {
  state: RunState;
  moment: Moment | null;
  phase: 'sheet' | 'plot' | 'struck';
}

interface Slot {
  y: number;
}

interface Layout {
  width: number;
  height: number;
  pitch: number;
  radius: number;
  /** Bubbles shrink a little on the plot, where eighty of them share the space. */
  dot: number;
  rows: Record<string, Slot>;
  /** Left edge of each round's block of columns. */
  blocks: Record<number, number>;
  frame: PlotFrame;
  plots: Record<number, { places: Map<string, Point>; curves: Curve[]; labels: number[] }>;
}

const BLOCK_GAP = 0.9;
/** Share of the lift that the light spends crossing the sheet. */
const SWEEP = 0.45;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const clamp = (t: number) => Math.max(0, Math.min(1, t));
const seedOf = (key: string) => {
  let h = 7;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) % 9973;
  return h / 9973;
};
const number = (questionId: string) => questionId.slice(1);

function sceneAt(timeline: Timeline, seconds: number): Scene {
  const plot = plotAt(timeline, seconds);
  const phase = !plot || plot.leaving ? 'sheet' : plot.strike > 0 || plot.moment.struck <= seconds ? 'struck' : 'plot';
  return { state: stateAt(timeline, seconds), moment: plot?.moment ?? null, phase };
}

/** Red pencil, a little different each time. */
function pencilStroke(seed: number, width: number, y: number): string {
  const wobble = (n: number) => (((seed * 1000 * (n + 3)) % 7) - 3) * 0.9;
  const points = [0, 0.22, 0.48, 0.74, 1].map((t, i) => `${(t * width).toFixed(1)} ${(y + wobble(i) + (0.5 - t) * 7).toFixed(1)}`);
  return `M${points[0]}Q${points[1]} ${points[2]}T${points[4]}`;
}

export function Replay({ events, notice, sample }: Props) {
  const timeline = useMemo(() => buildTimeline(events), [events]);
  const jumps = useMemo(() => stops(timeline), [timeline]);
  const final = timeline.states.at(-1)!;
  const [scene, setScene] = useState<Scene>(() => sceneAt(timeline, 0));
  const [playing, setPlaying] = useState(false);
  const [layout, setLayout] = useState<Layout | null>(null);

  const stage = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const scrubber = useRef<HTMLInputElement>(null);
  const painter = useRef<BubblePainter | null>(null);
  const clock = useRef(0);
  const shown = useRef(scene);
  const layoutRef = useRef<Layout | null>(null);
  const touched = useRef(false);
  const titleId = useId();

  /** Draws one instant. The only place that turns time into pixels. */
  const show = useCallback(
    (seconds: number) => {
      const t = Math.max(0, Math.min(timeline.duration, seconds));
      clock.current = t;
      const place = layoutRef.current;
      const plot = plotAt(timeline, t);
      const here = stateAt(timeline, t);

      if (place && painter.current) {
        const { pitch, radius, dot, rows, blocks, plots } = place;
        const bubbles: Bubble[] = [];
        const away = plot?.away ?? 0;
        const sheet = 1 - clamp(plot?.leaving ? away * 1.4 : away * 2.2);
        const spots = plot ? plots[plot.moment.round]?.places : undefined;
        // Every printed bubble: the whole budget, including what is never spent.
        for (const row of Object.values(rows)) {
          for (const { round, columns } of timeline.rounds) {
            for (let c = 0; c < columns; c++) {
              if (sheet <= 0) continue;
              bubbles.push({ x: blocks[round]! + (c + 0.5) * pitch, y: row.y, rx: radius, ry: radius, ring: 0.5 * sheet, fill: 0, drawn: 0, letter: -1, seed: 0, dashed: 0, tint: 0 });
            }
          }
        }
        for (const [key, cell] of timeline.cells) {
          const row = rows[cell.questionId];
          if (!row) continue;
          const home = { x: blocks[cell.round]! + (cell.column + 0.5) * pitch, y: row.y };
          if (cell.lostAt !== null && t >= cell.lostAt && sheet > 0) {
            bubbles.push({ ...home, rx: radius * 0.45, ry: radius * 0.45, ring: sheet, fill: 0, drawn: 0, letter: -1, seed: 0, dashed: 0, tint: 0 });
          }
          if (cell.gradedAt === null || t < cell.gradedAt) continue;
          const score = final.cells[key]?.grade?.score;
          if (score === undefined) continue;
          const drawn = clamp((t - cell.gradedAt) / PACE.fill);
          const target = spots?.get(key);
          let { x, y } = home;
          let size = radius;
          let fade = 1;
          let tint = 0;
          if (plot && target) {
            // Each bubble leaves as the light reaches it.
            const p = ease(clamp((away - SWEEP * (home.x / place.width)) / (1 - SWEEP)));
            const arc = Math.sin(Math.PI * p) * (18 + 60 * seedOf(`${key}!`));
            x = home.x + (target.x - home.x) * p;
            y = home.y + (target.y - home.y) * p - arc;
            size = (radius + (dot - radius) * p) * (1 + 0.5 * Math.sin(Math.PI * p));
            // Only now, with every mark given, is it shown who was bluffing.
            if (final.candidates[cell.candidateId]?.kind === 'bluffer') tint = p;
          } else if (plot) {
            fade = sheet;
          }
          if (fade <= 0) continue;
          bubbles.push({ x, y, rx: size, ry: size, ring: 0, fill: strength(score) * fade, drawn, letter: -1, seed: seedOf(key), dashed: 0, tint });
        }
        painter.current.paint(bubbles, ALL_SCANNED);
      }

      const root = stage.current;
      if (root) {
        root.style.setProperty('--plot', String(plot ? clamp((plot.away - 0.45) / 0.55) : 0));
        root.style.setProperty('--sweep', String(plot && !plot.leaving ? clamp(plot.away / SWEEP) : 0));
        root.style.setProperty('--curve', String(plot ? (plot.leaving ? 1 : ease(plot.curve)) : 0));
        root.style.setProperty('--strike', String(plot ? plot.strike : 0));
      }
      if (scrubber.current && document.activeElement !== scrubber.current) scrubber.current.value = String(t);

      const before = shown.current;
      const next = sceneAt(timeline, t);
      if (before.state !== here || before.phase !== next.phase || before.moment !== next.moment) {
        shown.current = next;
        setScene(next);
      }
    },
    [timeline, final],
  );

  const measure = useCallback(() => {
    const box = field.current;
    if (!box) return;
    const bounds = box.getBoundingClientRect();
    const width = bounds.width;
    const height = bounds.height;
    const columns = timeline.rounds.reduce((n, r) => n + r.columns, 0);
    const margin = parseFloat(getComputedStyle(box).getPropertyValue('--margin')) || 0;
    const pitch = (width - margin) / (columns + BLOCK_GAP * (timeline.rounds.length - 1));
    const radius = Math.min(pitch * 0.41, 13);
    const rows: Record<string, Slot> = {};
    for (const el of stage.current?.querySelectorAll<HTMLElement>('[data-row]') ?? []) {
      const r = el.getBoundingClientRect();
      if (r.height > 0) rows[el.dataset.row!] = { y: r.top + r.height / 2 - bounds.top };
    }
    const blocks: Record<number, number> = {};
    let x = margin;
    for (const { round, columns: n } of timeline.rounds) {
      blocks[round] = x;
      x += (n + BLOCK_GAP) * pitch;
    }
    const frame = plotFrame({ width, height });
    const dot = Math.min(radius, width < 480 ? 4.6 : 8.5);
    const plots: Layout['plots'] = {};
    for (const moment of timeline.moments) {
      const at = stateAt(timeline, moment.drawn);
      const live = [...new Set([...timeline.cells.values()].filter((c) => c.round === moment.round).map((c) => c.questionId))];
      const cells = Object.values(at.cells).filter((c) => live.includes(c.questionId) && c.grade);
      const drawn = curves(frame, live, cells, at);
      plots[moment.round] = {
        places: settle(frame, dot, cells, at),
        curves: drawn,
        labels: spread(drawn.map((c) => c.end.y), 19, frame.top + 4, frame.bottom - 4),
      };
    }
    const next = { width, height, pitch, radius, dot, rows, blocks, frame, plots };
    layoutRef.current = next;
    setLayout(next);
    painter.current?.resize(width, height);
    show(clock.current);
  }, [timeline, show]);

  useLayoutEffect(() => {
    if (!canvas.current || !field.current || !stage.current) return;
    painter.current = createPainter(canvas.current, paletteFrom(field.current));
    const observer = new ResizeObserver(measure);
    const offTheme = onTheme(() => {
      if (field.current) painter.current?.recolour(paletteFrom(field.current));
      show(clock.current);
    });
    observer.observe(field.current);
    observer.observe(stage.current);
    for (const row of stage.current.querySelectorAll('.row')) observer.observe(row);
    return () => {
      offTheme();
      observer.disconnect();
      painter.current?.destroy();
      painter.current = null;
    };
  }, [measure, show]);

  // The clock runs only while playing and only while on screen.
  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let id = requestAnimationFrame(function tick(now) {
      // A background tab returns with a huge gap; do not skip the story.
      const step = Math.min(0.1, (now - last) / 1000);
      last = now;
      const from = clock.current;
      show(from + step);
      for (const cell of timeline.cells.values()) {
        if (cell.gradedAt !== null && cell.gradedAt > from && cell.gradedAt <= clock.current) scratch(0.06);
      }
      if (timeline.moments.some((m) => m.struck - PACE.strike > from && m.struck - PACE.strike <= clock.current)) scratch(0.7);
      if (clock.current >= timeline.duration) setPlaying(false);
      else id = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(id);
  }, [playing, show, timeline]);

  // Starts by itself the first time it is seen, unless the visitor prefers less motion.
  useEffect(() => {
    const el = field.current;
    if (!el) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      show(timeline.duration);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        if (!entry.isIntersecting) setPlaying(false);
        else if (!touched.current && clock.current < timeline.duration) setPlaying(true);
      },
      { threshold: 0.6 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [show, timeline]);

  const jump = (to: number) => {
    touched.current = true;
    setPlaying(false);
    show(to);
  };
  const toggle = () => {
    touched.current = true;
    if (!playing && clock.current >= timeline.duration) show(0);
    setPlaying(!playing);
  };

  // The tour moves the story to the part it is talking about.
  useEffect(() => {
    const cue = (e: Event) => {
      const part = (e as CustomEvent<ReplayCue>).detail;
      const first = timeline.moments[0];
      const start = timeline.rounds[0]?.start ?? 0;
      touched.current = true;
      const marking = Math.min(...[...timeline.cells.values()].map((c) => c.gradedAt ?? Infinity));
      show(part === 'plot' && first ? first.struck : part === 'marking' && marking < Infinity ? marking : start);
      setPlaying(part === 'marking' && !matchMedia('(prefers-reduced-motion: reduce)').matches);
    };
    addEventListener(REPLAY_CUE, cue);
    return () => removeEventListener(REPLAY_CUE, cue);
  }, [show, timeline]);

  const { state, moment, phase } = scene;
  const plotted = moment && layout ? layout.plots[moment.round] : undefined;
  const marked = Object.values(state.cells).filter((c) => c.round === state.round && c.state === 'graded').length;
  const planned = Object.values(state.cells).filter((c) => c.round === state.round).length;

  return (
    <section className="run" aria-labelledby={titleId}>
      <header className="run__head">
        <h2 id={titleId}>Eight questions for a {final.role}</h2>
        <p>{notice}</p>
      </header>

      {/* Links to the run land here, with the whole sheet in view, because it only plays when it can be seen. */}
      <div className="stage" id="run" ref={stage} data-phase={phase}>
        <div className="stage__top">
          <p className="stage__status" role="status">
            {statusLine(state, moment, phase, marked, planned)}
          </p>
          {sample && <p className="tag">Sample data, not a result</p>}
        </div>

        <ol className="rows">
          {final.questions.map((q) => {
            const written = state.questions.length > 0;
            const result = state.results[q.id];
            const out = state.droppedIn[q.id];
            const striking = out !== undefined && phase === 'struck' && moment?.round === out;
            const struck = out !== undefined && (striking || !moment || moment.round > out || phase === 'sheet');
            return (
              <li key={q.id} className="row" data-kept={(!struck && state.status === 'finished') || undefined} data-out={struck || undefined} data-striking={striking || undefined}>
                <span className="row__number">{number(q.id)}</span>
                <div className="row__text">
                  {/* Laid out from the start, so rows never change height under their bubbles. */}
                  <p data-blank={!written || undefined}>{q.text}</p>
                  {struck && (
                    <svg className="row__strike" preserveAspectRatio="none" viewBox="0 0 400 40" aria-hidden="true">
                      <path d={pencilStroke(seedOf(q.text), 400, 20)} pathLength={1} />
                    </svg>
                  )}
                </div>
                <p className="row__result">
                  {result && result.separation !== null && (
                    <>
                      <b>{result.separation.toFixed(2)}</b>
                      <span>
                        {result.interval.low.toFixed(2)} to {result.interval.high.toFixed(2)}
                      </span>
                    </>
                  )}
                  {struck && <em>{q.source === 'control' ? `Planted, out in ${out}` : `Out in round ${out}`}</em>}
                  {!struck && state.status === 'finished' && <em>{q.source === 'control' ? 'Planted, but kept' : 'Kept'}</em>}
                </p>
                <span className="row__slot" data-row={q.id} aria-hidden="true" />
              </li>
            );
          })}
        </ol>

        <div className="field" ref={field}>
          <div className="field__rounds" aria-hidden="true">
            {layout &&
              timeline.rounds.map(({ round, columns }) => (
                <span key={round} style={{ left: layout.blocks[round], width: columns * layout.pitch }}>
                  Round {round}
                </span>
              ))}
          </div>
          {/* Phones only: the questions are listed under the sheet, so rows here carry just their numbers. */}
          <ol className="slots" aria-hidden="true">
            {final.questions.map((q) => (
              <li key={q.id} data-row={q.id} data-out={(state.droppedIn[q.id] ?? 9) < state.round || undefined}>
                {number(q.id)}
              </li>
            ))}
          </ol>
          <div className="sweep" aria-hidden="true" />
          {layout && <Axes frame={layout.frame} width={layout.width} height={layout.height} />}
          {layout && plotted && (
            <svg className="field__curves" viewBox={`0 0 ${layout.width} ${layout.height}`} aria-hidden="true">
              <defs>
                {/* Orange over the bluffers, white over people who have done the work: a good question joins low orange to high white. */}
                <linearGradient id="who" gradientUnits="userSpaceOnUse" x1={layout.frame.left + layout.frame.bluffers * 0.6} x2={layout.frame.left + layout.frame.bluffers * 1.35} y1={0} y2={0}>
                  <stop offset="0" stopColor="var(--bluff)" />
                  <stop offset="1" stopColor="var(--light)" />
                </linearGradient>
              </defs>
              {plotted.curves.map((c, i) => {
                const out = state.droppedIn[c.questionId] === moment?.round;
                const y = plotted.labels[i]!;
                const x = layout.frame.right + 8;
                return (
                  <g key={c.questionId} data-out={out || undefined}>
                    <path className="curve" d={c.path} pathLength={1} />
                    <path className="curve__lead" d={`M${c.end.x + 3} ${c.end.y}L${x - 3} ${y}`} />
                    <text x={x} y={y + 5}>
                      {number(c.questionId)}
                    </text>
                    {out && <path className="curve__strike" d={`M${x - 5} ${y + 5}L${x + 16} ${y - 6}`} pathLength={1} />}
                  </g>
                );
              })}
            </svg>
          )}
          <canvas ref={canvas} aria-hidden="true" />
        </div>

        <div className="controls">
          <button type="button" className="button" onClick={toggle}>
            {playing ? 'Pause' : clock.current >= timeline.duration ? 'Play again' : 'Play'}
          </button>
          <button type="button" className="button button--quiet" aria-label="Back a round" onClick={() => jump([...jumps].reverse().find((s) => s < clock.current - 0.05) ?? 0)}>
            Back
          </button>
          <button type="button" className="button button--quiet" onClick={() => jump(jumps.find((s) => s > clock.current + 0.05) ?? timeline.duration)}>
            Next round
          </button>
          <label className="controls__scrub">
            <span className="sr">Position in the run</span>
            <input
              ref={scrubber}
              type="range"
              min={0}
              max={timeline.duration}
              step={0.1}
              defaultValue={0}
              aria-valuetext={state.round ? `Round ${state.round}, ${marked} of ${planned} answers marked` : 'Writing the questions'}
              onChange={(e) => jump(Number(e.target.value))}
            />
          </label>
        </div>
      </div>

      <dl className="key">
        <div>
          <dt>Bright</dt>
          <dd>a high mark</dd>
        </div>
        <div>
          <dt>Dim</dt>
          <dd>a low mark</dd>
        </div>
        <div>
          <dt className="key__bluff">
              <InkName capital />
            </dt>
          <dd>a bluffer, shown only after marking</dd>
        </div>
        <div>
          <dt>Empty</dt>
          <dd>never asked, or not yet marked</dd>
        </div>
        <div>
          <dt>Small ring inside</dt>
          <dd>the answer was lost</dd>
        </div>
        <div>
          <dt>0.50</dt>
          <dd>a coin toss: the chance that someone who has done the work outscores a bluffer. Under it, the range it could be.</dd>
        </div>
      </dl>

    </section>
  );
}

function Axes({ frame, width, height }: { frame: PlotFrame; width: number; height: number }) {
  const from = frame.left + frame.bluffers;
  return (
    <div className="axes" aria-hidden="true">
      <svg viewBox={`0 0 ${width} ${height}`}>
        <rect x={frame.left} y={frame.top} width={frame.bluffers} height={frame.bottom - frame.top} />
        {[0, 2, 4, 6, 8, 10].map((s) => (
          <line key={s} x1={frame.left} x2={frame.right} y1={plotY(frame, s)} y2={plotY(frame, s)} data-base={s === 0 || undefined} />
        ))}
      </svg>
      {[0, 5, 10].map((s) => (
        <span key={s} className="axes__mark" style={{ top: plotY(frame, s), width: frame.left - 6 }}>
          {s}
        </span>
      ))}
      <span className="axes__name" style={{ left: frame.left, width: frame.bluffers - 8, top: frame.bottom + 14 }}>
        <b>Bluffers</b> none of the work
      </span>
      <span className="axes__name" style={{ left: from + 8, width: (frame.right - from) / 2 - 12, top: frame.bottom + 14 }}>
        Did a little
      </span>
      <span className="axes__name axes__name--end" style={{ right: width - plotX(frame, 1, false), width: (frame.right - from) / 2 - 12, top: frame.bottom + 14 }}>
        Did it all
      </span>
    </div>
  );
}

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function statusLine(state: RunState, moment: Moment | null, phase: Scene['phase'], marked: number, planned: number): string {
  if (state.status === 'idle' || state.round === 0) return 'Writing eight questions. Two are planted: weak ones that should lose.';
  if (phase === 'plot') return 'One line per question. A good one climbs: bluffers score low, people who did the work score high.';
  const dropped = Object.values(state.droppedIn).filter((r) => r === (moment?.round ?? state.round)).length;
  if (phase === 'struck') {
    return dropped > 0 ? `${count(dropped, 'question')} out. The rest meet a fresh set of candidates.` : `${count(state.questions.length - Object.keys(state.droppedIn).length, 'question')} left at the end.`;
  }
  return `Round ${state.round}. ${marked} of ${planned} answers marked. The marker never sees who is bluffing.`;
}
