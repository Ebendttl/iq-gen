import type { RunEvent } from '../engine/events';
import { cellKey, initialState, reduce, type RunState } from '../engine/reducer';

/**
 * Lays a run's events out on a viewing clock. A real run spends minutes waiting
 * on a rate limit; a replay keeps the order of events and drops the waiting.
 *
 * Everything the replay shows is a function of (timeline, seconds), so playing,
 * scrubbing, pausing and jumping are the same operation.
 */

export interface Moment {
  round: number;
  /** Bubbles leave the sheet. */
  lift: number;
  /** All of them have landed on the plot. */
  settled: number;
  /** Curves are fully drawn. */
  drawn: number;
  /** Rejected questions have been struck through. */
  struck: number;
  /** Bubbles are back on the sheet. Infinity for the last round, which stays plotted. */
  back: number;
}

export interface CellTiming {
  questionId: string;
  candidateId: string;
  round: number;
  /** Position within its round's block of columns. */
  column: number;
  gradedAt: number | null;
  lostAt: number | null;
}

export interface Timeline {
  duration: number;
  /** states[i] is the run after events[0..i]; shownAt[i] is when that state appears. */
  states: RunState[];
  shownAt: number[];
  cells: Map<string, CellTiming>;
  moments: Moment[];
  rounds: { round: number; start: number; columns: number }[];
}

export const PACE = {
  setup: 0.35,
  questions: 1.4,
  roundStart: 0.5,
  answer: 0.12,
  gradeSheet: 0.75,
  mark: 0.07,
  /** How long one bubble takes to darken. */
  fill: 0.35,
  beforeLift: 0.6,
  lift: 1.9,
  draw: 1.3,
  read: 1.6,
  strike: 1.2,
  back: 1.3,
} as const;

export function buildTimeline(events: readonly RunEvent[]): Timeline {
  let t = 0;
  let state = initialState;
  const states: RunState[] = [];
  const shownAt: number[] = [];
  const cells = new Map<string, CellTiming>();
  const moments: Moment[] = [];
  const rounds: Timeline['rounds'] = [];
  const lastRound = Math.max(0, ...events.map((e) => (e.type === 'round.started' ? e.data.round : 0)));

  for (const event of events) {
    state = reduce(state, event);
    let shown = t;
    switch (event.type) {
      case 'questions.ready':
        t += PACE.questions;
        break;
      case 'round.started': {
        const { round, candidates, questionIds } = event.data;
        rounds.push({ round, start: t, columns: candidates.length });
        for (const questionId of questionIds) {
          candidates.forEach((c, column) =>
            cells.set(cellKey(questionId, c.id), { questionId, candidateId: c.id, round, column, gradedAt: null, lostAt: null }),
          );
        }
        t += PACE.roundStart;
        break;
      }
      case 'answers.ready':
        t += PACE.answer;
        break;
      case 'answers.failed':
        for (const cell of cells.values()) if (cell.candidateId === event.data.candidateId) cell.lostAt = t;
        t += PACE.answer;
        break;
      case 'grades.ready': {
        // Marks land in the sheet's own column order, like someone working along a row.
        const landed = event.data.grades
          .map((g) => cells.get(cellKey(event.data.questionId, g.candidateId)))
          .filter((c): c is CellTiming => c !== undefined)
          .sort((a, b) => a.column - b.column);
        landed.forEach((cell, i) => (cell.gradedAt = t + i * PACE.mark));
        shown = t + landed.length * PACE.mark;
        t += PACE.gradeSheet;
        break;
      }
      case 'grades.failed':
        for (const id of event.data.candidateIds) {
          const cell = cells.get(cellKey(event.data.questionId, id));
          if (cell && cell.gradedAt === null) cell.lostAt = t;
        }
        t += PACE.answer;
        break;
      case 'round.ended': {
        const lift = t + PACE.beforeLift;
        const settled = lift + PACE.lift;
        const drawn = settled + PACE.draw;
        const struck = drawn + PACE.read + (event.data.dropped.length > 0 ? PACE.strike : 0);
        const last = event.data.round === lastRound;
        moments.push({ round: event.data.round, lift, settled, drawn, struck, back: last ? Infinity : struck + PACE.back });
        // Results appear once the curves that show them have been drawn.
        shown = drawn;
        t = last ? struck : struck + PACE.back;
        break;
      }
      case 'run.finished':
        t += PACE.read;
        break;
      default:
        t += PACE.setup;
    }
    states.push(state);
    // Never let a later event appear before an earlier one.
    shownAt.push(Math.max(shown, shownAt.at(-1) ?? 0));
  }
  return { duration: t, states, shownAt, cells, moments, rounds };
}

export function stateAt(timeline: Timeline, seconds: number): RunState {
  let lo = 0;
  let hi = timeline.shownAt.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (timeline.shownAt[mid]! <= seconds) lo = mid + 1;
    else hi = mid;
  }
  return timeline.states[lo - 1] ?? initialState;
}

const ramp = (t: number, from: number, to: number) => (t <= from ? 0 : t >= to ? 1 : (t - from) / (to - from));

export interface PlotView {
  moment: Moment;
  /** 0 on the sheet, 1 on the plot. */
  away: number;
  /** Rising while the bubbles return, so the plot fades rather than rewinds. */
  leaving: boolean;
  curve: number;
  strike: number;
}

/** What the signature moment looks like at a time, or null while the sheet is being marked. */
export function plotAt(timeline: Timeline, seconds: number): PlotView | null {
  const moment = timeline.moments.find((m) => seconds >= m.lift && seconds < m.back);
  if (!moment) return null;
  const leaving = seconds > moment.struck && moment.back !== Infinity;
  return {
    moment,
    away: leaving ? 1 - ramp(seconds, moment.struck, moment.back) : ramp(seconds, moment.lift, moment.settled),
    leaving,
    curve: ramp(seconds, moment.settled, moment.drawn),
    strike: ramp(seconds, moment.struck - PACE.strike, moment.struck),
  };
}

/** Places worth jumping to: the start, each round's plot once read, and the end. */
export function stops(timeline: Timeline): number[] {
  const plots = timeline.moments.map((m) => m.struck - 0.01);
  return [0, ...plots.slice(0, -1), timeline.duration];
}
