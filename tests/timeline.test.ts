import { describe, expect, it } from 'vitest';
import { replay } from '../src/engine/reducer';
import { smoothMarks } from '../src/engine/stats';
import { recordings } from '../src/recordings';
import { buildTimeline, plotAt, stateAt, stops } from '../src/replay/timeline';
import { statusLine } from '../src/ui/Replay';

const { events } = recordings()[0]!;
const timeline = buildTimeline(events);

describe('timeline', () => {
  it('ends in exactly the state the log describes', () => {
    expect(stateAt(timeline, timeline.duration)).toEqual(replay(events));
  });
  it('starts empty and never shows events out of order', () => {
    expect(stateAt(timeline, -1).status).toBe('idle');
    expect([...timeline.shownAt].sort((a, b) => a - b)).toEqual(timeline.shownAt);
  });
  it('gives a time to every mark in the log, and to no others', () => {
    const marks = events.flatMap((e) => (e.type === 'grades.ready' ? e.data.grades : [])).length;
    const cells = [...timeline.cells.values()];
    expect(cells.filter((c) => c.gradedAt !== null)).toHaveLength(marks);
    expect(cells.filter((c) => c.gradedAt === null)).toHaveLength(replay(events).outcome!.lost);
    expect(cells.every((c) => c.gradedAt === null || c.lostAt === null)).toBe(true);
  });
  it('has every bubble marked before a round lifts off', () => {
    for (const m of timeline.moments) {
      for (const c of timeline.cells.values()) if (c.round === m.round && c.gradedAt !== null) expect(c.gradedAt).toBeLessThan(m.lift);
    }
  });
  it('lifts, settles, draws, strikes and returns in that order, and stays plotted at the end', () => {
    for (const m of timeline.moments) {
      expect(m.lift).toBeLessThan(m.settled);
      expect(m.settled).toBeLessThan(m.drawn);
      expect(m.drawn).toBeLessThan(m.struck);
      expect(m.struck).toBeLessThan(m.back);
    }
    expect(plotAt(timeline, timeline.duration)).toMatchObject({ away: 1, curve: 1, strike: 1, leaving: false });
  });
  it('plays in under a minute', () => {
    expect(timeline.duration).toBeGreaterThan(20);
    expect(timeline.duration).toBeLessThan(60);
    expect(stops(timeline)).toHaveLength(timeline.moments.length + 1);
  });
});

describe('sample data', () => {
  it('steps aside as soon as there is a real run', () => {
    const sample = { ...recordings()[0]!, slug: 'sample', kind: 'sample' as const };
    const real = { ...sample, slug: 'real', kind: 'recorded' as const };
    expect(recordings([sample])).toEqual([sample]);
    expect(recordings([sample, real])).toEqual([real]);
  });
});

describe('smoothMarks', () => {
  const at = (score: (a: number) => number) => [0, 0, 0.2, 0.5, 0.8, 0.9].map((ability) => ({ ability, score: score(ability) }));
  it('is flat for a question that tells you nothing and climbs for one that works', () => {
    expect(smoothMarks(at(() => 5), 0)).toBeCloseTo(5);
    expect(smoothMarks(at(() => 5), 0.9)).toBeCloseTo(5);
    const good = at((a) => 2 + 7 * a);
    expect(smoothMarks(good, 0.9)! - smoothMarks(good, 0)!).toBeGreaterThan(4);
  });
  it('says nothing where there is nobody', () => {
    expect(smoothMarks([], 0.5)).toBeNull();
    expect(smoothMarks([{ ability: 0, score: 5 }], 1)).toBeNull();
  });
});

describe('the line above the sheet', () => {
  it('counts the questions left before the log has announced the winners', () => {
    const last = timeline.moments.at(-1)!;
    const early = stateAt(timeline, last.struck - 0.05);
    expect(early.outcome).toBeFalsy();
    const kept = replay(events).outcome!.winners.length;
    expect(statusLine(early, last, 'struck', 0, 0)).toBe(`${kept} questions left at the end.`);
  });
});
