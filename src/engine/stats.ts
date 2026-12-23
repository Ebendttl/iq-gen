import type { Rng } from './random';

export interface Interval {
  low: number;
  high: number;
}

export const mean = (xs: readonly number[]): number =>
  xs.length === 0 ? NaN : xs.reduce((a, b) => a + b, 0) / xs.length;

/**
 * Probability that a random member of `strong` outscores a random member of
 * `weak`, ties counting half (the Mann-Whitney AUC). 0.5 means the question
 * tells you nothing; 1 means it always puts the right person ahead.
 */
export function outscoreProbability(strong: readonly number[], weak: readonly number[]): number {
  if (strong.length === 0 || weak.length === 0) return NaN;
  let wins = 0;
  for (const s of strong) for (const w of weak) wins += s > w ? 1 : s === w ? 0.5 : 0;
  return wins / (strong.length * weak.length);
}

/** Wilson score interval for a proportion. */
export function wilson(p: number, n: number, z = 1.96): Interval {
  const z2 = z * z;
  const mid = (p + z2 / (2 * n)) / (1 + z2 / n);
  const half = (z / (1 + z2 / n)) * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n));
  return { low: Math.max(0, mid - half), high: Math.min(1, mid + half) };
}

function resample(rng: Rng, xs: readonly number[]): number[] {
  return xs.map(() => xs[Math.floor(rng() * xs.length)] as number);
}

function percentile(sorted: readonly number[], q: number): number {
  const at = (sorted.length - 1) * q;
  const lo = Math.floor(at);
  const a = sorted[lo] as number;
  const b = sorted[Math.min(lo + 1, sorted.length - 1)] as number;
  return a + (b - a) * (at - lo);
}

/**
 * 95% interval for outscoreProbability: a stratified percentile bootstrap,
 * widened to at least the Wilson interval on the same number of people.
 *
 * The widening matters. When every capable candidate beats every bluffer, each
 * bootstrap resample does too, and the plain bootstrap reports [1, 1]: complete
 * certainty from about twenty people.
 */
export function outscoreInterval(
  strong: readonly number[],
  weak: readonly number[],
  rng: Rng,
  samples = 2_000,
): Interval {
  if (strong.length === 0 || weak.length === 0) return { low: 0, high: 1 };
  const draws: number[] = [];
  for (let i = 0; i < samples; i++) draws.push(outscoreProbability(resample(rng, strong), resample(rng, weak)));
  draws.sort((a, b) => a - b);
  const floor = wilson(outscoreProbability(strong, weak), strong.length + weak.length);
  return {
    low: Math.min(percentile(draws, 0.025), floor.low),
    high: Math.max(percentile(draws, 0.975), floor.high),
  };
}

export interface PairedScores {
  strong: { a: number; b: number }[];
  weak: { a: number; b: number }[];
}

export interface Comparison {
  difference: number;
  interval: Interval;
  separable: boolean;
}

/**
 * Compares two questions on the candidates who answered both. Resampling whole
 * candidates keeps each person's two scores together, so shared luck cancels.
 */
export function compareQuestions(pairs: PairedScores, rng: Rng, samples = 2_000): Comparison {
  const { strong, weak } = pairs;
  if (strong.length === 0 || weak.length === 0) {
    return { difference: 0, interval: { low: -1, high: 1 }, separable: false };
  }
  const diff = (s: PairedScores['strong'], w: PairedScores['weak']) =>
    outscoreProbability(s.map((x) => x.a), w.map((x) => x.a)) -
    outscoreProbability(s.map((x) => x.b), w.map((x) => x.b));
  const draw = <T,>(xs: readonly T[]) => xs.map(() => xs[Math.floor(rng() * xs.length)] as T);
  const draws: number[] = [];
  for (let i = 0; i < samples; i++) draws.push(diff(draw(strong), draw(weak)));
  draws.sort((x, y) => x - y);
  const interval = { low: percentile(draws, 0.025), high: percentile(draws, 0.975) };
  return { difference: diff(strong, weak), interval, separable: interval.low > 0 || interval.high < 0 };
}

function ranks(xs: readonly number[]): number[] {
  const order = xs.map((x, i) => ({ x, i })).sort((a, b) => a.x - b.x);
  const out = new Array<number>(xs.length);
  for (let i = 0; i < order.length; ) {
    let j = i;
    while (j + 1 < order.length && order[j + 1]!.x === order[i]!.x) j++;
    for (let k = i; k <= j; k++) out[order[k]!.i] = (i + j) / 2 + 1;
    i = j + 1;
  }
  return out;
}

/** Spearman rank correlation with average ranks for ties. NaN if either side is constant. */
export function spearman(xs: readonly number[], ys: readonly number[]): number {
  if (xs.length !== ys.length || xs.length < 2) return NaN;
  const a = ranks(xs);
  const b = ranks(ys);
  const ma = mean(a);
  const mb = mean(b);
  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i]! - ma;
    const y = b[i]! - mb;
    num += x * y;
    da += x * x;
    db += y * y;
  }
  return da === 0 || db === 0 ? NaN : num / Math.sqrt(da * db);
}

/**
 * Smoothed average of marks across ability (a Gaussian kernel). It assumes no
 * shape, so a question that does nothing draws a flat line and one that favours
 * bluffers draws a falling one. Null where no candidate is near enough to say.
 */
export function smoothMarks(points: readonly { ability: number; score: number }[], at: number, bandwidth = 0.18): number | null {
  let weight = 0;
  let total = 0;
  for (const p of points) {
    const w = Math.exp(-0.5 * ((p.ability - at) / bandwidth) ** 2);
    weight += w;
    total += w * p.score;
  }
  return weight < 1e-3 ? null : total / weight;
}
