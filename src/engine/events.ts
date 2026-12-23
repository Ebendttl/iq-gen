import type { CandidateKind, ModelPlan } from './config';
import type { Usage } from './model';
import type { Competency, InventoryItem } from './schemas';
import type { Comparison, Interval } from './stats';

export interface Question {
  id: string;
  text: string;
  source: 'generated' | 'control' | 'visitor';
  /** Index into competencies. Null when nobody claimed one. */
  competency: number | null;
}

export interface Candidate {
  id: string;
  kind: CandidateKind;
  /** Share of the inventory this person has actually done, 0 to 1. */
  ability: number;
  manner: string;
  /** Item index to episode index. */
  done: Record<number, number>;
  heardOf: number[];
  neverTouched: number[];
}

export interface Grade {
  candidateId: string;
  score: number;
  quote: string;
  reason: string;
}

export interface QuestionResult {
  questionId: string;
  /** P(capable outscores bluffer) over every round so far. Null without marks on both sides. */
  separation: number | null;
  interval: Interval;
  capableMean: number | null;
  blufferMean: number | null;
  graded: number;
}

export interface Guide {
  questionId: string;
  listenFor: string[];
  probe: string;
}

export interface EventBody {
  'run.started': { role: string; seed: string; visitorQuestion: string | null; controls: string[]; models: ModelPlan };
  'competencies.ready': { competencies: Competency[]; usage: Usage };
  'questions.written': { questions: { text: string; competency: number }[]; usage: Usage };
  'questions.ready': { questions: Question[] };
  'questions.read': { readings: { questionId: string; asksFor: string; counts: string }[]; usage: Usage };
  'inventory.ready': { competency: number; items: InventoryItem[]; usage: Usage };
  'round.started': { round: number; questionIds: string[]; candidates: Candidate[] };
  'answers.ready': { round: number; candidateId: string; answers: { questionId: string; text: string }[]; usage: Usage };
  'answers.failed': { round: number; candidateId: string; error: string };
  'grades.ready': { round: number; questionId: string; grades: Grade[]; rejected: { candidateId: string; why: string }[]; usage: Usage };
  'grades.failed': { round: number; questionId: string; candidateIds: string[]; error: string };
  'round.ended': { round: number; results: QuestionResult[]; kept: string[]; dropped: string[] };
  'guide.ready': { guides: Guide[]; usage: Usage };
  'guide.failed': { error: string };
  'run.finished': {
    winners: QuestionResult[];
    comparisons: ({ a: string; b: string } & Comparison)[];
    planned: number;
    lost: number;
    /** Reasons not to trust this run. Empty when there are none. */
    doubts: ('control-in-final' | 'answers-lost')[];
    reliable: boolean;
  };
}

export type EventType = keyof EventBody;

export type RunEvent = {
  [T in EventType]: {
    /** Position in the log, from 1. */
    seq: number;
    /** Names the step. A run holds at most one event per key, which is what
     *  makes resuming safe: a step already in the log is never paid for again. */
    key: string;
    type: T;
    at: string;
    data: EventBody[T];
  };
}[EventType];

export interface EventLog {
  read(afterSeq?: number): Promise<RunEvent[]>;
  /** Appends unless the key exists; either way returns the stored event. */
  append<T extends EventType>(key: string, type: T, data: EventBody[T]): Promise<Extract<RunEvent, { type: T }>>;
}
