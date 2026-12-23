import { describe, expect, it } from 'vitest';
import { between, rngFor, type Rng } from '../src/engine/random';
import { compareQuestions, outscoreInterval, outscoreProbability, spearman, wilson } from '../src/engine/stats';

const normal = (rng: Rng) => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());

describe('outscoreProbability', () => {
  it('is 1 when every strong score is higher and 0 when every one is lower', () => {
    expect(outscoreProbability([7, 8, 9], [1, 2])).toBe(1);
    expect(outscoreProbability([1, 2], [7, 8, 9])).toBe(0);
  });
  it('counts ties as half', () => {
    expect(outscoreProbability([5, 5], [5, 5])).toBe(0.5);
    expect(outscoreProbability([6, 4], [4])).toBe(0.75);
  });
  it('is NaN when a group is empty', () => {
    expect(outscoreProbability([], [1])).toBeNaN();
  });
});

describe('outscoreInterval', () => {
  it('does not claim certainty from a small perfect split', () => {
    const { low, high } = outscoreInterval([8, 8, 9, 9], [1, 2, 2, 3], rngFor('s', 'perfect'));
    expect(high).toBe(1);
    expect(low).toBeGreaterThan(0.5);
    expect(low).toBeLessThan(0.75);
  });
  it('narrows as people are added', () => {
    const width = (n: number) => {
      const rng = rngFor('s', `width${n}`);
      const s = Array.from({ length: n }, () => between(rng, 3, 9));
      const w = Array.from({ length: n }, () => between(rng, 1, 7));
      const i = outscoreInterval(s, w, rng, 500);
      return i.high - i.low;
    };
    expect(width(60)).toBeLessThan(width(8));
  });
  it('covers the true value at close to the nominal rate for a finalist-sized sample', () => {
    // Strong ~ N(1.2, 1), weak ~ N(0, 1): the true probability is Phi(1.2 / sqrt 2) = 0.802.
    const rng = rngFor('s', 'coverage');
    let covered = 0;
    const trials = 400;
    for (let t = 0; t < trials; t++) {
      const strong = Array.from({ length: 11 }, () => normal(rng) + 1.2);
      const weak = Array.from({ length: 11 }, () => normal(rng));
      const i = outscoreInterval(strong, weak, rng, 400);
      if (i.low <= 0.802 && i.high >= 0.802) covered++;
    }
    expect(covered / trials).toBeGreaterThan(0.92);
  });
  it('is reproducible from its seed', () => {
    const run = () => outscoreInterval([5, 7, 8], [2, 6, 3], rngFor('s', 'same'));
    expect(run()).toEqual(run());
  });
});

describe('compareQuestions', () => {
  const people = (n: number, a: number, b: number) => Array.from({ length: n }, (_, i) => ({ a: a + (i % 2), b: b + (i % 2) }));
  it('separates a question that works from one that does not', () => {
    const r = compareQuestions({ strong: people(10, 8, 5), weak: people(10, 2, 5) }, rngFor('s', 'c'));
    expect(r.difference).toBeCloseTo(0.5);
    expect(r.separable).toBe(true);
  });
  it('says so when two questions perform alike', () => {
    expect(compareQuestions({ strong: people(4, 8, 8), weak: people(4, 2, 2) }, rngFor('s', 'c')).separable).toBe(false);
  });
  it('claims nothing without shared candidates', () => {
    expect(compareQuestions({ strong: [], weak: [] }, rngFor('s', 'c')).separable).toBe(false);
  });
});

describe('wilson and spearman', () => {
  it('matches published Wilson values', () => {
    const { low, high } = wilson(0.5, 10);
    expect(low).toBeCloseTo(0.237, 2);
    expect(high).toBeCloseTo(0.763, 2);
  });
  it('ranks with ties', () => {
    expect(spearman([1, 2, 3], [10, 20, 30])).toBeCloseTo(1);
    expect(spearman([1, 2, 3], [3, 2, 1])).toBeCloseTo(-1);
    expect(spearman([1, 2, 2, 3], [1, 2, 3, 4])).toBeCloseTo(0.949, 2);
    expect(spearman([1, 1, 1], [1, 2, 3])).toBeNaN();
  });
});
