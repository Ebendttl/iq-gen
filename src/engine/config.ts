/** Every model ID, price and budget number lives here and nowhere else. */

export type Thinking = 'minimal' | 'low' | 'medium' | 'high';
export type Job = 'write' | 'inventory' | 'answer' | 'grade';

export interface ModelChoice {
  id: string;
  thinking: Thinking;
  /** Per-attempt timeout. */
  timeoutMs: number;
  maxOutputTokens: number;
}

export type ModelPlan = Record<Job, ModelChoice>;

/**
 * Two presets. `free` holds the models that answer on a free-tier key; `planned`
 * holds the ones this was designed for, which need billing. Switch with
 * DEFAULT_PRESET below, or MODEL_PRESET in the environment. IDs checked 2026-12-23.
 */
export const PRESETS = {
  free: {
    write: { id: 'gemini-helium', thinking: 'low', timeoutMs: 45_000, maxOutputTokens: 8_000 },
    inventory: { id: 'gemini-3.5-flash-lite', thinking: 'low', timeoutMs: 45_000, maxOutputTokens: 8_000 },
    answer: { id: 'gemini-3.5-flash-lite', thinking: 'minimal', timeoutMs: 30_000, maxOutputTokens: 6_000 },
    grade: { id: 'gemini-3.5-flash-lite', thinking: 'medium', timeoutMs: 45_000, maxOutputTokens: 8_000 },
  },
  planned: {
    write: { id: 'gemini-4-hydrogen', thinking: 'low', timeoutMs: 45_000, maxOutputTokens: 8_000 },
    inventory: { id: 'gemini-3.5-flash-lite', thinking: 'low', timeoutMs: 45_000, maxOutputTokens: 8_000 },
    answer: { id: 'gemini-3.5-flash-lite', thinking: 'minimal', timeoutMs: 30_000, maxOutputTokens: 6_000 },
    grade: { id: 'gemini-3.8-flash', thinking: 'low', timeoutMs: 45_000, maxOutputTokens: 8_000 },
  },
} satisfies Record<string, ModelPlan>;

export type PresetName = keyof typeof PRESETS;
const DEFAULT_PRESET: PresetName = 'free';

export function presetNamed(name: string | undefined): PresetName {
  if (!name) return DEFAULT_PRESET;
  if (Object.hasOwn(PRESETS, name)) return name as PresetName;
  throw new Error(`Unknown MODEL_PRESET "${name}". Use one of: ${Object.keys(PRESETS).join(', ')}`);
}

export const ACTIVE_PRESET: PresetName = presetNamed(process.env.MODEL_PRESET);
export const MODELS: ModelPlan = PRESETS[ACTIVE_PRESET];

/** Free-tier requests per minute, a little under the limits the API reported on 2026-12-23
 *  (gemini-helium 5 a minute and 20 a day; gemini-3.5-flash-lite 15 a minute). */
export const FREE_TIER_RPM: Record<string, number> = {
  'gemini-helium': 4,
  'gemini-3.5-flash-lite': 13,
};

/** USD per million tokens. Thinking tokens are billed as output. */
export interface Price {
  input: number;
  output: number;
}

/** Standard-tier list prices from the Gemini pricing page, read 2026-12-23. */
export function priceOf(model: string, at: Date): Price | null {
  switch (model) {
    case 'gemini-4-hydrogen':
    case 'gemini-helium':
      return { input: 1.5, output: 7.5 };
    case 'gemini-3.8-flash':
      // Introductory price ends with 2026.
      return at < new Date('2027-01-01T00:00:00Z') ? { input: 0.75, output: 3.75 } : { input: 1.5, output: 7.5 };
    case 'gemini-3.5-flash-lite':
      return { input: 0.3, output: 2.5 };
    default:
      return null;
  }
}

export type CandidateKind = 'capable' | 'middling' | 'junior' | 'bluffer';

export interface RoundPlan {
  /** Fresh candidates per kind. */
  cast: Record<CandidateKind, number>;
}

export const PLAN = {
  questions: 8,
  controls: 2,
  competencies: 5,
  itemsPerCompetency: 4,
  /** Questions kept after round 1. */
  keepAfterFirst: 4,
  /** Round 1: 8 x 10 = 80 answers. Round 2: 4 x 8 = 32. */
  opening: [
    { cast: { capable: 4, middling: 1, junior: 1, bluffer: 4 } },
    { cast: { capable: 3, middling: 1, junior: 1, bluffer: 3 } },
  ] satisfies [RoundPlan, RoundPlan],
  /** Final round spends what is left: 2 x 9 or 3 x 6 = 18 answers. */
  final: {
    2: { cast: { capable: 4, middling: 1, junior: 0, bluffer: 4 } },
    3: { cast: { capable: 3, middling: 0, junior: 0, bluffer: 3 } },
  } satisfies Record<2 | 3, RoundPlan>,
  bootstrapSamples: 2_000,
} as const;

export const LIMITS = {
  roleChars: 80,
  questionChars: 400,
  concurrency: 12,
  maxAttempts: 6,
  /** Above this share of answers lost, a run is marked unreliable. */
  maxLostShare: 0.05,
  maxSingleWaitMs: 90_000,
  maxQueuedMs: 240_000,
} as const;
