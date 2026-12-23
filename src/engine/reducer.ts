import type { ModelPlan } from './config';
import type { Candidate, EventBody, Grade, Guide, Question, QuestionResult, RunEvent } from './events';
import type { Usage } from './model';
import type { Competency } from './schemas';

export interface AnswerCell {
  round: number;
  questionId: string;
  candidateId: string;
  state: 'waiting' | 'answered' | 'graded' | 'lost';
  text: string | null;
  grade: Grade | null;
}

export interface RunState {
  lastSeq: number;
  status: 'idle' | 'preparing' | 'testing' | 'finished';
  role: string;
  models: ModelPlan | null;
  startedAt: string | null;
  finishedAt: string | null;
  competencies: Competency[];
  questions: Question[];
  candidates: Record<string, Candidate & { round: number }>;
  /** Keyed by cellKey(). */
  cells: Record<string, AnswerCell>;
  round: number;
  results: Record<string, QuestionResult>;
  /** Question ID to the round that dropped it. */
  droppedIn: Record<string, number>;
  guides: Record<string, Guide>;
  outcome: EventBody['run.finished'] | null;
  totals: { calls: number; attempts: number; graded: number; costUsd: number; unpriced: boolean };
}

export const cellKey = (questionId: string, candidateId: string): string => `${questionId}/${candidateId}`;

export const initialState: RunState = {
  lastSeq: 0,
  status: 'idle',
  role: '',
  models: null,
  startedAt: null,
  finishedAt: null,
  competencies: [],
  questions: [],
  candidates: {},
  cells: {},
  round: 0,
  results: {},
  droppedIn: {},
  guides: {},
  outcome: null,
  totals: { calls: 0, attempts: 0, graded: 0, costUsd: 0, unpriced: false },
};

function spend(totals: RunState['totals'], usage: Usage): RunState['totals'] {
  return {
    ...totals,
    calls: totals.calls + 1,
    attempts: totals.attempts + usage.attempts,
    costUsd: totals.costUsd + (usage.costUsd ?? 0),
    unpriced: totals.unpriced || usage.costUsd === null,
  };
}

function patchCells(state: RunState, updates: AnswerCell[]): RunState['cells'] {
  const cells = { ...state.cells };
  for (const cell of updates) cells[cellKey(cell.questionId, cell.candidateId)] = cell;
  return cells;
}

/** Pure. Live runs, reconnects, shared links and replays all go through here.
 *  Events already applied are ignored, so overlapping deliveries are harmless. */
export function reduce(state: RunState, event: RunEvent): RunState {
  if (event.seq <= state.lastSeq) return state;
  const next = apply(state, event);
  return { ...next, lastSeq: event.seq };
}

function apply(state: RunState, event: RunEvent): RunState {
  switch (event.type) {
    case 'run.started':
      return { ...state, status: 'preparing', role: event.data.role, models: event.data.models, startedAt: event.at };
    case 'competencies.ready':
      return { ...state, competencies: event.data.competencies, totals: spend(state.totals, event.data.usage) };
    case 'questions.written':
    case 'questions.read':
    case 'inventory.ready':
      return { ...state, totals: spend(state.totals, event.data.usage) };
    case 'questions.ready':
      return { ...state, questions: event.data.questions };
    case 'round.started': {
      const { round, questionIds, candidates } = event.data;
      return {
        ...state,
        status: 'testing',
        round,
        candidates: { ...state.candidates, ...Object.fromEntries(candidates.map((c) => [c.id, { ...c, round }])) },
        cells: patchCells(
          state,
          questionIds.flatMap((questionId) =>
            candidates.map((c) => ({ round, questionId, candidateId: c.id, state: 'waiting' as const, text: null, grade: null })),
          ),
        ),
      };
    }
    case 'answers.ready': {
      const { candidateId, answers, usage } = event.data;
      const given = new Map(answers.map((a) => [a.questionId, a.text]));
      const updates = Object.values(state.cells)
        .filter((c) => c.candidateId === candidateId)
        .map((c): AnswerCell => {
          const text = given.get(c.questionId);
          return text === undefined ? { ...c, state: 'lost' } : { ...c, state: 'answered', text };
        });
      return { ...state, cells: patchCells(state, updates), totals: spend(state.totals, usage) };
    }
    case 'answers.failed': {
      const lost = Object.values(state.cells).filter((c) => c.candidateId === event.data.candidateId);
      return { ...state, cells: patchCells(state, lost.map((c) => ({ ...c, state: 'lost' }))) };
    }
    case 'grades.ready': {
      const { questionId, grades, usage } = event.data;
      const updates = grades.flatMap((grade): AnswerCell[] => {
        const cell = state.cells[cellKey(questionId, grade.candidateId)];
        return cell ? [{ ...cell, state: 'graded', grade }] : [];
      });
      const totals = spend(state.totals, usage);
      return { ...state, cells: patchCells(state, updates), totals: { ...totals, graded: totals.graded + updates.length } };
    }
    case 'grades.failed': {
      const { questionId, candidateIds } = event.data;
      const updates = candidateIds.flatMap((id): AnswerCell[] => {
        const cell = state.cells[cellKey(questionId, id)];
        return cell && cell.state !== 'graded' ? [{ ...cell, state: 'lost' }] : [];
      });
      return { ...state, cells: patchCells(state, updates) };
    }
    case 'round.ended': {
      const { round, results, dropped } = event.data;
      return {
        ...state,
        results: { ...state.results, ...Object.fromEntries(results.map((r) => [r.questionId, r])) },
        droppedIn: { ...state.droppedIn, ...Object.fromEntries(dropped.map((id) => [id, round])) },
      };
    }
    case 'guide.ready':
      return {
        ...state,
        guides: Object.fromEntries(event.data.guides.map((g) => [g.questionId, g])),
        totals: spend(state.totals, event.data.usage),
      };
    case 'guide.failed':
      return state;
    case 'run.finished':
      return { ...state, status: 'finished', finishedAt: event.at, outcome: event.data };
  }
}

export const replay = (events: readonly RunEvent[]): RunState => events.reduce(reduce, initialState);
