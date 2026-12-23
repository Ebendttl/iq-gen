import type { z } from 'zod';
import { castRound } from './cast';
import { LIMITS, PLAN, type Job, type RoundPlan } from './config';
import { CONTROL_QUESTIONS } from './controls';
import type { Candidate, EventBody, EventLog, EventType, Grade, Question, QuestionResult, RunEvent } from './events';
import { ModelError, type Model } from './model';
import { answersPrompt, competenciesPrompt, gradePrompt, guidePrompt, inventoryPrompt, questionsPrompt, readingsPrompt, type Prompt } from './prompts';
import { quoteAppears } from './quote';
import { rngFor, shuffle } from './random';
import { answersOut, CompetenciesOut, GradesOut, GuideOut, InventoryOut, questionsOut, readingsOut, type Competency, type InventoryItem } from './schemas';
import { compareQuestions, mean, outscoreInterval, outscoreProbability } from './stats';

export interface RunInput {
  role: string;
  seed: string;
  visitorQuestion?: string | null;
  /** Fixes the control questions. Otherwise the seed picks them. */
  controls?: string[];
}

export class RunRefused extends Error {
  override name = 'RunRefused';
}

interface Scored {
  candidate: Candidate;
  score: number;
  text: string;
}

/**
 * Runs an experiment, or finishes one that stopped partway.
 *
 * There is no separate resume path. Every paid call sits behind `once`, which
 * returns the logged result if that step is already in the log. All other
 * choices come from the seed, so replaying them gives the same answer.
 */
export async function executeRun(log: EventLog, model: Model, input: RunInput): Promise<void> {
  const logged = new Map<string, RunEvent>((await log.read()).map((e) => [e.key, e]));

  async function once<T extends EventType>(key: string, type: T, make: () => Promise<EventBody[T]> | EventBody[T]) {
    const event = logged.get(key) ?? (await log.append(key, type, await make()));
    logged.set(key, event);
    // A step that was given up on stays given up on, so a resumed run matches the original.
    if (event.type !== type) throw new ModelError(`${key} already ended as ${event.type}`, false, 0);
    return event as Extract<RunEvent, { type: T }>;
  }

  const ask = <T>(job: Job, prompt: Prompt, schema: z.ZodType<T>) => model.call({ job, ...prompt, schema });

  const start = await once('start', 'run.started', () => ({
    role: input.role.trim().slice(0, LIMITS.roleChars),
    seed: input.seed,
    visitorQuestion: input.visitorQuestion?.trim().slice(0, LIMITS.questionChars) || null,
    controls: input.controls ?? shuffle(rngFor(input.seed, 'controls/pick'), CONTROL_QUESTIONS).slice(0, PLAN.controls),
    models: model.plan,
  }));
  const { role, seed, visitorQuestion, controls } = start.data;

  const { competencies } = (
    await once('competencies', 'competencies.ready', async () => {
      const { value, usage } = await ask('write', competenciesPrompt(role, PLAN.competencies), CompetenciesOut);
      if (!value.isRealRole) throw new RunRefused('That does not look like a job title.');
      return { competencies: value.competencies, usage };
    })
  ).data;

  // The question writer never sees the inventory and the inventory writer never
  // sees the questions, so neither can be fitted to the other.
  const [questions, items] = await Promise.all([
    prepareQuestions(role, seed, competencies, visitorQuestion),
    prepareInventory(role, competencies),
  ]);

  const { readings } = (
    await once('questions/read', 'questions.read', async () => {
      const { value, usage } = await ask('grade', readingsPrompt(role, questions.map((q) => q.text)), readingsOut(questions.length));
      return { readings: value.readings.map((r) => ({ questionId: questions[r.question - 1]!.id, asksFor: r.asksFor, counts: r.counts })), usage };
    })
  ).data;
  const readingOf = new Map(readings.map((r) => [r.questionId, r]));

  const scores = new Map<string, Scored[]>(questions.map((q) => [q.id, []]));

  async function playRound(round: number, plan: RoundPlan, live: Question[], keep: (ranked: QuestionResult[]) => number) {
    const { candidates } = (
      await once(`r${round}/start`, 'round.started', () => ({
        round,
        questionIds: live.map((q) => q.id),
        candidates: castRound(seed, round, plan, items.length),
      }))
    ).data;

    const answers = await Promise.all(candidates.map((c) => collectAnswers(round, c, live)));
    await Promise.all(
      live.map(async (question) => {
        const given = answers.flatMap((a, i) => {
          const text = a.get(question.id);
          return text === undefined ? [] : [{ candidate: candidates[i]!, text }];
        });
        const grades = await gradeQuestion(round, question, given);
        for (const { candidate, text } of given) {
          const grade = grades.get(candidate.id);
          if (grade) scores.get(question.id)!.push({ candidate, text, score: grade.score });
        }
      }),
    );

    const ranked = live.map((q) => summarise(q.id, round)).sort(byStrength);
    const kept = ranked.slice(0, keep(ranked)).map((r) => r.questionId);
    const dropped = ranked.map((r) => r.questionId).filter((id) => !kept.includes(id));
    const ended = await once(`r${round}/end`, 'round.ended', () => ({ round, results: ranked, kept, dropped }));
    const survivors = new Set(ended.data.kept);
    return live.filter((q) => survivors.has(q.id));
  }

  async function collectAnswers(round: number, candidate: Candidate, live: Question[]): Promise<Map<string, string>> {
    const key = `r${round}/answer/${candidate.id}`;
    try {
      // Each person hears the questions in their own order.
      const asked = shuffle(rngFor(seed, `order/${candidate.id}`), live);
      const { data } = await once(key, 'answers.ready', async () => {
        const { value, usage } = await ask('answer', answersPrompt(role, candidate, items, asked), answersOut(asked.length));
        const byQuestion = new Map(value.answers.map((a) => [asked[a.question - 1]!.id, a.answer]));
        return { round, candidateId: candidate.id, answers: [...byQuestion].map(([questionId, text]) => ({ questionId, text })), usage };
      });
      return new Map(data.answers.map((a) => [a.questionId, a.text]));
    } catch (error) {
      if (!canSkip(error)) throw error;
      await once(key, 'answers.failed', () => ({ round, candidateId: candidate.id, error: error.message }));
      return new Map();
    }
  }

  async function gradeQuestion(round: number, question: Question, given: { candidate: Candidate; text: string }[]) {
    const grades = new Map<string, Grade>();
    let pending = given;
    // A second pass covers answers the grader skipped or misquoted.
    for (const pass of [1, 2]) {
      if (pending.length === 0) break;
      const key = `r${round}/grade/${question.id}/${pass}`;
      try {
        const { data } = await once(key, 'grades.ready', () => gradeOnce(round, question, pending, key));
        for (const g of data.grades) grades.set(g.candidateId, g);
      } catch (error) {
        if (!canSkip(error)) throw error;
        await once(key, 'grades.failed', () => ({ round, questionId: question.id, candidateIds: pending.map((p) => p.candidate.id), error: error.message }));
        break;
      }
      pending = pending.filter((p) => !grades.has(p.candidate.id));
    }
    return grades;
  }

  async function gradeOnce(round: number, question: Question, pending: { candidate: Candidate; text: string }[], key: string) {
    const rng = rngFor(seed, key);
    const labels = shuffle(rng, 'ABCDEFGHJKLMNPQRSTUVWXYZ'.split('')).slice(0, pending.length);
    const sheet = shuffle(rng, pending).map((p, i) => ({ ...p, label: labels[i]! }));
    const { value, usage } = await ask('grade', gradePrompt(role, competencies, question.text, readingOf.get(question.id)!, sheet), GradesOut);
    const marks = new Map(value.grades.map((g) => [g.label.trim(), g]));
    const grades: Grade[] = [];
    const rejected: { candidateId: string; why: string }[] = [];
    for (const { label, candidate, text } of sheet) {
      const mark = marks.get(label);
      if (!mark) rejected.push({ candidateId: candidate.id, why: 'no mark returned' });
      else if (!quoteAppears(mark.quote, text)) rejected.push({ candidateId: candidate.id, why: 'quote not in answer' });
      else grades.push({ candidateId: candidate.id, score: mark.score, quote: mark.quote, reason: mark.reason });
    }
    return { round, questionId: question.id, grades, rejected, usage };
  }

  function summarise(questionId: string, round: number): QuestionResult {
    const all = scores.get(questionId)!;
    const capable = scoresOf(all, 'capable');
    const bluffer = scoresOf(all, 'bluffer');
    return {
      questionId,
      separation: orNull(outscoreProbability(capable, bluffer)),
      interval: outscoreInterval(capable, bluffer, rngFor(seed, `interval/${questionId}/${round}`), PLAN.bootstrapSamples),
      capableMean: orNull(mean(capable)),
      blufferMean: orNull(mean(bluffer)),
      graded: all.length,
    };
  }

  function compare(a: string, b: string) {
    const other = new Map(scores.get(b)!.map((s) => [s.candidate.id, s.score]));
    const paired = (kind: Candidate['kind']) =>
      scores.get(a)!.flatMap((s) => {
        const score = other.get(s.candidate.id);
        return s.candidate.kind === kind && score !== undefined ? [{ a: s.score, b: score }] : [];
      });
    return compareQuestions({ strong: paired('capable'), weak: paired('bluffer') }, rngFor(seed, `compare/${a}/${b}`), PLAN.bootstrapSamples);
  }

  let live = await playRound(1, PLAN.opening[0], questions, () => PLAN.keepAfterFirst);
  // Keep a third finalist only when the evidence cannot tell it from the second.
  live = await playRound(2, PLAN.opening[1], live, (ranked) => {
    const [, second, third] = ranked;
    return second && third && !compare(second.questionId, third.questionId).separable ? 3 : 2;
  });
  const finalists = live.length === 2 ? 2 : 3;
  await playRound(3, PLAN.final[finalists], live, (ranked) => ranked.length);

  const winners = live.map((q) => summarise(q.id, 3)).sort(byStrength);
  await writeGuide(winners);

  const comparisons = winners.flatMap((w, i) =>
    winners.slice(i + 1).map((v) => ({ a: w.questionId, b: v.questionId, ...compare(w.questionId, v.questionId) })),
  );
  const isControl = new Set(questions.filter((q) => q.source === 'control').map((q) => q.id));
  const events = await log.read();
  const planned = events.reduce((n, e) => n + (e.type === 'round.started' ? e.data.questionIds.length * e.data.candidates.length : 0), 0);
  const graded = [...scores.values()].reduce((n, s) => n + s.length, 0);
  const lost = planned - graded;
  const doubts: EventBody['run.finished']['doubts'] = [
    ...(winners.some((w) => isControl.has(w.questionId)) ? ['control-in-final' as const] : []),
    ...(lost / planned > LIMITS.maxLostShare ? ['answers-lost' as const] : []),
  ];
  await once('finish', 'run.finished', () => ({ winners, comparisons, planned, lost, doubts, reliable: doubts.length === 0 }));

  async function prepareQuestions(role: string, seed: string, competencies: Competency[], visitor: string | null): Promise<Question[]> {
    const count = PLAN.questions - PLAN.controls - (visitor ? 1 : 0);
    const written = await once('questions/written', 'questions.written', async () => {
      const { value, usage } = await ask('write', questionsPrompt(role, competencies, count), questionsOut(count));
      return { questions: value.questions.map((q) => ({ text: q.text, competency: q.competency - 1 })), usage };
    });
    const ready = await once('questions/ready', 'questions.ready', () => {
      const rng = rngFor(seed, 'controls');
      const pool: Omit<Question, 'id'>[] = [
        ...written.data.questions.map((q) => ({ ...q, source: 'generated' as const })),
        ...controls.map((text) => ({ text, source: 'control' as const, competency: null })),
        ...(visitor ? [{ text: visitor, source: 'visitor' as const, competency: null }] : []),
      ];
      return { questions: shuffle(rng, pool).map((q, i) => ({ id: `q${i + 1}`, ...q })) };
    });
    return ready.data.questions;
  }

  async function prepareInventory(role: string, competencies: Competency[]): Promise<InventoryItem[]> {
    const parts = await Promise.all(
      competencies.map((c, i) =>
        once(`inventory/${i}`, 'inventory.ready', async () => {
          const { value, usage } = await ask('inventory', inventoryPrompt(role, c, PLAN.itemsPerCompetency), InventoryOut);
          return { competency: i, items: value.items, usage };
        }),
      ),
    );
    return parts.flatMap((p) => p.data.items);
  }

  async function writeGuide(winners: QuestionResult[]): Promise<void> {
    const byId = new Map(questions.map((q) => [q.id, q]));
    const briefs = winners.map((w) => {
      const { best, bluff } = exemplars(scores.get(w.questionId)!);
      return { question: byId.get(w.questionId)!.text, best, bluff };
    });
    try {
      await once('guide', 'guide.ready', async () => {
        const { value, usage } = await ask('write', guidePrompt(role, briefs), GuideOut);
        const guides = value.guides.flatMap((g) => {
          const winner = winners[g.question - 1];
          return winner ? [{ questionId: winner.questionId, listenFor: g.listenFor, probe: g.probe }] : [];
        });
        return { guides, usage };
      });
    } catch (error) {
      if (!canSkip(error)) throw error;
      await once('guide', 'guide.failed', () => ({ error: error.message }));
    }
  }
}

const scoresOf = (all: Scored[], kind: Candidate['kind']) => all.filter((s) => s.candidate.kind === kind).map((s) => s.score);

/** One failed call is skipped so the run can go on. Running out of quota is not skippable. */
const canSkip = (error: unknown): error is ModelError => error instanceof ModelError && !error.outOfQuota;

// NaN does not survive JSON, and the log must read back exactly as written.
const orNull = (x: number) => (Number.isNaN(x) ? null : x);

/**
 * Strongest first, by the low end of the interval: how good the question is at
 * worst, given the evidence. Ranking on the estimate itself would let a perfect
 * score from two marks beat a near-perfect one from twenty. Equal samples often
 * tie, so the average gap in marks decides those.
 */
export function byStrength(a: QuestionResult, b: QuestionResult): number {
  const gap = (r: QuestionResult) => (r.capableMean === null || r.blufferMean === null ? -99 : r.capableMean - r.blufferMean);
  return b.interval.low - a.interval.low || gap(b) - gap(a) || a.questionId.localeCompare(b.questionId);
}

/** The best capable answer beside the best a bluffer managed: the fairest contrast. */
export function exemplars(all: { candidate: Candidate; score: number; text: string }[]): { best: string; bluff: string } {
  const top = (kind: Candidate['kind']) => all.filter((s) => s.candidate.kind === kind).sort((a, b) => b.score - a.score)[0]?.text ?? '';
  return { best: top('capable'), bluff: top('bluffer') };
}

