import { z } from 'zod';
import { PLAN } from './config';

const text = z.string().trim().min(1);

export const Competency = z.object({
  name: text,
  why: text.describe('One sentence: why this decides success in the role.'),
  strong: text.describe('What evidence of real skill sounds like.'),
  adequate: text.describe('What partial evidence sounds like.'),
  weak: text.describe('What no evidence sounds like.'),
});
export type Competency = z.infer<typeof Competency>;

export const CompetenciesOut = z.object({
  isRealRole: z.boolean().describe('False if the text is not a job or occupation.'),
  competencies: z.array(Competency).min(PLAN.competencies).max(PLAN.competencies),
});

export const questionsOut = (count: number) =>
  z.object({
    questions: z
      .array(z.object({ text, competency: z.number().int().min(1).max(PLAN.competencies) }))
      .min(count)
      .max(count),
  });

/** One thing a person in this role may or may not have lived through. */
export const InventoryItem = z.object({
  topic: text.describe('A piece of work, in under 10 words.'),
  surface: text.describe('What someone who has only read about it would say. One sentence.'),
  episodes: z
    .array(text)
    .min(2)
    .max(2)
    .describe('Two different first-hand accounts, each 2 to 3 sentences.'),
});
export type InventoryItem = z.infer<typeof InventoryItem>;

export const InventoryOut = z.object({
  items: z.array(InventoryItem).min(PLAN.itemsPerCompetency).max(PLAN.itemsPerCompetency),
});

/** Every question must be answered once. A partial set is a failed call, not a short answer sheet. */
/** What a question asks for, read from its wording before anyone answers it. */
export const readingsOut = (count: number) =>
  z.object({
    readings: z
      .array(
        z.object({
          question: z.number().int().min(1).max(count),
          asksFor: text.describe('What the person is asked to supply. One sentence.'),
          counts: text.describe('What in an answer would respond to that. One sentence.'),
        }),
      )
      .min(count)
      .max(count)
      .refine((all) => new Set(all.map((r) => r.question)).size === count, 'each question must be read once'),
  });

export const answersOut = (count: number) =>
  z.object({
    answers: z
      .array(
        z.object({
          question: z.number().int().min(1).max(count),
          asked: text.describe('What this question asks the person to supply. Under 12 words.'),
          answer: text,
        }),
      )
      .min(count)
      .max(count)
      .refine((all) => new Set(all.map((a) => a.question)).size === count, 'each question must be answered once'),
  });

export const GradesOut = z.object({
  grades: z.array(
    z.object({
      label: text,
      quote: text.describe('Copied word for word from the answer.'),
      reason: text.describe('Under 25 words.'),
      score: z.number().int().min(0).max(10),
    }),
  ),
});

export const GuideOut = z.object({
  guides: z.array(
    z.object({
      question: z.number().int().min(1),
      listenFor: z.array(text).min(2).max(3),
      probe: text,
    }),
  ),
});

/** Gemini accepts a subset of JSON Schema; zod's extra keys are harmless but noisy. */
export function toModelSchema(schema: z.ZodType): Record<string, unknown> {
  const strip = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(strip);
    if (node === null || typeof node !== 'object') return node;
    return Object.fromEntries(
      Object.entries(node)
        .filter(([k]) => k !== '$schema' && k !== 'minLength' && k !== 'maxLength')
        .map(([k, v]) => [k, strip(v)]),
    );
  };
  return strip(z.toJSONSchema(schema)) as Record<string, unknown>;
}
