import { smoothMarks } from '../engine/stats';
import type { RunEvent } from '../engine/events';
import { buildTimeline, stateAt } from './timeline';

export interface Mark {
  /** Share of the work this candidate has done, 0 to 1. */
  ability: number;
  bluffer: boolean;
  score: number;
}

/** One question's round 1 marks, ready to stand up as a wall. */
export interface Wall {
  id: string;
  text: string;
  planted: boolean;
  /** The round that dropped it, or null if it was kept. */
  out: number | null;
  separation: number | null;
  low: number;
  high: number;
  blufferMean: number | null;
  doerMean: number | null;
  marks: Mark[];
  /** Average mark among bluffers, then along ability from 0 to the strongest candidate. */
  start: number;
  line: { ability: number; score: number }[];
}

const mean = (all: number[]) => (all.length ? all.reduce((a, b) => a + b, 0) / all.length : null);

/** Round 1 only: it is the one round where every question met the same candidates. Weakest first. */
export function wallsOf(events: readonly RunEvent[]): Wall[] {
  const timeline = buildTimeline(events);
  const final = timeline.states.at(-1)!;
  const first = timeline.moments[0];
  if (!first) return [];
  const then = stateAt(timeline, first.drawn);
  return then.questions
    .map((q): Wall => {
      const marks = Object.values(then.cells).flatMap((c): Mark[] => {
        const who = then.candidates[c.candidateId];
        return c.questionId === q.id && c.round === first.round && c.grade && who ? [{ ability: who.ability, bluffer: who.kind === 'bluffer', score: c.grade.score }] : [];
      });
      const furthest = Math.max(0, ...marks.map((m) => m.ability));
      const line = Array.from({ length: 41 }, (_, i) => (i / 40) * furthest).flatMap((ability) => {
        const score = smoothMarks(marks, ability);
        return score === null ? [] : [{ ability, score }];
      });
      const result = then.results[q.id];
      return {
        id: q.id,
        text: q.text,
        planted: q.source === 'control',
        out: final.droppedIn[q.id] ?? null,
        separation: result?.separation ?? null,
        low: result?.interval.low ?? 0,
        high: result?.interval.high ?? 1,
        blufferMean: mean(marks.filter((m) => m.bluffer).map((m) => m.score)),
        doerMean: mean(marks.filter((m) => !m.bluffer).map((m) => m.score)),
        marks,
        start: line[0]?.score ?? 0,
        line,
      };
    })
    .sort((a, b) => (a.separation ?? 0) - (b.separation ?? 0) || (a.doerMean ?? 0) - (a.blufferMean ?? 0) - ((b.doerMean ?? 0) - (b.blufferMean ?? 0)));
}
