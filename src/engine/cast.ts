import { type CandidateKind, type RoundPlan } from './config';
import type { Candidate } from './events';
import { between, pick, rngFor, shuffle, type Rng } from './random';

/** Share of the inventory done, and share of the rest at least heard about. */
const RECORD: Record<CandidateKind, { done: [number, number]; heard: [number, number] }> = {
  capable: { done: [0.7, 0.95], heard: [1, 1] },
  middling: { done: [0.4, 0.55], heard: [0.5, 0.7] },
  junior: { done: [0.1, 0.25], heard: [0.4, 0.6] },
  // Well read, has done none of it.
  bluffer: { done: [0, 0], heard: [0.85, 1] },
};

/** Manner is dealt separately from ability so that polish does not give skill away. */
const MANNERS = [
  'plain and brief',
  'warm and a little rambling',
  'hesitant, corrects themselves',
  'precise and dry',
  'relaxed and conversational',
] as const;
const BLUFFER_MANNERS = [
  'polished, confident, upbeat',
  'smooth and authoritative, fond of frameworks',
  'charming, answers instantly, never doubts themselves',
] as const;

function deal(rng: Rng, id: string, kind: CandidateKind, itemCount: number, episodes: number): Candidate {
  const order = shuffle(rng, Array.from({ length: itemCount }, (_, i) => i));
  const doneCount = Math.round(between(rng, ...RECORD[kind].done) * itemCount);
  const rest = order.slice(doneCount);
  const heardCount = Math.round(between(rng, ...RECORD[kind].heard) * rest.length);
  return {
    id,
    kind,
    ability: doneCount / itemCount,
    manner: pick(rng, kind === 'bluffer' ? BLUFFER_MANNERS : MANNERS),
    done: Object.fromEntries(order.slice(0, doneCount).map((i) => [i, Math.floor(rng() * episodes)])),
    heardOf: rest.slice(0, heardCount).sort((a, b) => a - b),
    neverTouched: rest.slice(heardCount).sort((a, b) => a - b),
  };
}

/** Fresh candidates for a round. Same seed and round, same people. */
export function castRound(seed: string, round: number, plan: RoundPlan, itemCount: number, episodes = 2): Candidate[] {
  const rng = rngFor(seed, `cast/${round}`);
  const kinds = (Object.entries(plan.cast) as [CandidateKind, number][]).flatMap(([k, n]) => Array<CandidateKind>(n).fill(k));
  return shuffle(rng, kinds).map((kind, i) => deal(rng, `r${round}c${i + 1}`, kind, itemCount, episodes));
}
