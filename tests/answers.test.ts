import { describe, expect, it } from 'vitest';
import { replay } from '../src/engine/reducer';
import { recordings } from '../src/recordings';
import { answersOf, around } from '../src/replay/answers';

const state = replay(recordings('preview')[0]!.events);
const all = answersOf(state);

describe('the answers behind a run', () => {
  it('shows every marked answer once, and counts the lost ones', () => {
    const ids = all.flatMap((q) => q.answers.map((a) => `${q.id}/${a.id}`));
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBe(state.totals.graded);
    expect(ids.length + all.reduce((n, q) => n + q.lost, 0)).toBe(state.outcome!.planned);
  });
  it('puts the best mark first', () => {
    for (const q of all) expect(q.answers.map((a) => a.score)).toEqual(q.answers.map((a) => a.score).sort((a, b) => b - a));
  });
  it('compares an experienced candidate with the best bluffer, whoever scored higher', () => {
    for (const q of all) {
      if (!q.pair) continue;
      expect(q.pair.strong.kind).toBe('capable');
      expect(q.pair.bluff.score).toBe(Math.max(...q.answers.filter((a) => a.kind === 'bluffer').map((a) => a.score)));
    }
  });
  it('finds the quoted words inside the answer they came from', () => {
    const quoted = all.flatMap((q) => q.answers).filter((a) => a.quote);
    const found = quoted.filter((a) => around(a.text, a.quote)[1]);
    for (const a of quoted) expect(around(a.text, a.quote).join('')).toBe(a.text);
    expect(found.length / quoted.length).toBeGreaterThan(0.9);
  });
  it('leaves an answer whole when the quote is missing', () => {
    expect(around('One two', 'three')).toEqual(['One two', '', '']);
    expect(around('One two', null)).toEqual(['One two', '', '']);
  });
});
