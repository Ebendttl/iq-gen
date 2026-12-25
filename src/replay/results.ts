import { replay } from '../engine/reducer';
import { recordings, type Recording } from '../recordings';

export interface PlantedResult {
  text: string;
  separation: number | null;
  low: number;
  high: number;
  /** The round that dropped it, or null if it was never dropped. */
  out: number | null;
}

export interface JobResult {
  slug: string;
  role: string;
  /** No planted question in the final, and few enough answers lost. */
  passed: boolean;
  planted: PlantedResult[];
  best: { text: string; separation: number; low: number; high: number } | null;
  marked: number;
  lost: number;
  calls: number;
  costUsd: number;
}

/** What each recorded job showed, read from its log. Pages quote these figures, so they can't be mistyped. */
export function results(all: Recording[] = recordings()): JobResult[] {
  return all.map(({ slug, events }) => {
    const s = replay(events);
    const written = s.questions
      .filter((q) => q.source !== 'control' && s.droppedIn[q.id] === undefined)
      .flatMap((q) => {
        const r = s.results[q.id];
        return r && r.separation !== null ? [{ text: q.text, separation: r.separation, low: r.interval.low, high: r.interval.high }] : [];
      })
      .sort((a, b) => b.separation - a.separation);
    return {
      slug,
      role: s.role,
      passed: s.outcome?.reliable === true,
      planted: s.questions
        .filter((q) => q.source === 'control')
        .map((q) => {
          const r = s.results[q.id];
          return { text: q.text, separation: r?.separation ?? null, low: r?.interval.low ?? 0, high: r?.interval.high ?? 1, out: s.droppedIn[q.id] ?? null };
        })
        .sort((a, b) => a.text.localeCompare(b.text)),
      best: written[0] ?? null,
      marked: s.totals.graded,
      lost: s.outcome?.lost ?? 0,
      calls: s.totals.calls,
      costUsd: s.totals.costUsd,
    };
  });
}

const WORDS = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
export const inWords = (n: number): string => WORDS[n] ?? String(n);

/** "one job out of three" */
export const tally = (jobs: JobResult[]): string => {
  const passed = jobs.filter((j) => j.passed).length;
  return `${inWords(passed)} ${passed === 1 ? 'job' : 'jobs'} out of ${inWords(jobs.length)}`;
};
