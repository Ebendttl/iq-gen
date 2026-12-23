import type { AnswerCell, RunState } from '../engine/reducer';
import { smoothMarks } from '../engine/stats';

export interface Box {
  width: number;
  height: number;
}

export interface PlotFrame {
  left: number;
  right: number;
  top: number;
  bottom: number;
  /** Width of the strip where bluffers sit. They have all done nothing, so ability cannot spread them. */
  bluffers: number;
}

export function plotFrame({ width, height }: Box): PlotFrame {
  const small = width < 480;
  return {
    left: small ? 22 : 34,
    right: width - (small ? 34 : 64),
    top: small ? 14 : 30,
    bottom: height - (small ? 44 : 64),
    bluffers: width * (small ? 0.34 : 0.32),
  };
}

/** Candidates who have done some of the work sit right of the bluffers' strip. */
export function plotX(frame: PlotFrame, ability: number, bluffer: boolean): number {
  if (bluffer) return frame.left + frame.bluffers / 2;
  const from = frame.left + frame.bluffers + 10;
  return from + ability * (frame.right - 10 - from);
}

export const plotY = (frame: PlotFrame, score: number): number => frame.bottom - (score / 10) * (frame.bottom - frame.top);

export interface Point {
  x: number;
  y: number;
}

/** Moves overlapping bubbles sideways so each one stays visible. Height is the mark, so it never changes. */
export function settle(frame: PlotFrame, radius: number, cells: readonly AnswerCell[], state: RunState): Map<string, Point> {
  const placed: Point[] = [];
  const out = new Map<string, Point>();
  const wall = frame.left + frame.bluffers;
  for (const cell of cells) {
    const who = state.candidates[cell.candidateId];
    if (!who || !cell.grade) continue;
    const y = plotY(frame, cell.grade.score);
    const home = plotX(frame, who.ability, who.kind === 'bluffer');
    // Bluffers stay on their side of the line and everyone else on the other.
    const [low, high] = who.kind === 'bluffer' ? [frame.left + radius, wall - radius] : [wall + radius, frame.right - radius];
    let x = home;
    // A crowded mark packs tighter rather than spilling out of its side.
    search: for (const squeeze of [1, 0.72, 0.5, 0.3]) {
      const gap = radius * 2 * squeeze + 0.5;
      for (let step = 0; step < 80; step++) {
        x = home + (step % 2 ? 1 : -1) * Math.ceil(step / 2) * (gap / 2);
        if (x >= low && x <= high && !placed.some((p) => Math.hypot(p.x - x, p.y - y) < gap - 0.5)) break search;
      }
      x = home;
    }
    placed.push({ x, y });
    out.set(`${cell.questionId}/${cell.candidateId}`, { x, y });
  }
  return out;
}

export interface Curve {
  questionId: string;
  path: string;
  end: Point;
}

export function curves(frame: PlotFrame, questionIds: readonly string[], cells: readonly AnswerCell[], state: RunState): Curve[] {
  return questionIds.flatMap((questionId) => {
    const points = cells.flatMap((c) => {
      const who = state.candidates[c.candidateId];
      return c.questionId === questionId && c.grade && who ? [{ ability: who.ability, score: c.grade.score }] : [];
    });
    if (points.length === 0) return [];
    const furthest = Math.max(...points.map((p) => p.ability));
    const steps = 32;
    const line: Point[] = [];
    const start = smoothMarks(points, 0);
    if (start !== null) line.push({ x: frame.left + frame.bluffers / 2, y: plotY(frame, start) });
    for (let i = 0; i <= steps; i++) {
      const ability = (i / steps) * furthest;
      const score = smoothMarks(points, ability);
      if (score !== null) line.push({ x: plotX(frame, ability, false), y: plotY(frame, score) });
    }
    const end = line.at(-1);
    if (!end) return [];
    return [{ questionId, path: `M${line.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L')}`, end }];
  });
}

/** Pushes labels apart vertically so they can all be read. */
export function spread(ys: readonly number[], gap: number, low: number, high: number): number[] {
  const order = ys.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y);
  let floor = low;
  for (const o of order) {
    o.y = Math.max(o.y, floor);
    floor = o.y + gap;
  }
  let ceiling = high;
  for (const o of [...order].reverse()) {
    o.y = Math.min(o.y, ceiling);
    ceiling = o.y - gap;
  }
  const out = new Array<number>(ys.length);
  for (const o of order) out[o.i] = o.y;
  return out;
}
