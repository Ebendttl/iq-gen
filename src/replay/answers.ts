import type { CandidateKind } from '../engine/config';
import type { RunState } from '../engine/reducer';

export interface AnswerRow {
  id: string;
  round: number;
  kind: CandidateKind;
  /** Share of the job's tasks this candidate has done, 0 to 1. */
  ability: number;
  text: string;
  score: number;
  /** The words the mark rests on. Checked against the answer when the run was made. */
  quote: string | null;
  reason: string;
}

export interface QuestionAnswers {
  id: string;
  number: string;
  text: string;
  planted: boolean;
  /** The round that dropped it, or null if it lasted. */
  out: number | null;
  /** Best mark first. */
  answers: AnswerRow[];
  lost: number;
  /** The best answer from someone experienced, beside the bluffer who came closest to passing for one. */
  pair: { strong: AnswerRow; bluff: AnswerRow } | null;
}

export const KIND_NAMES: Record<CandidateKind, string> = {
  capable: 'Did most of it',
  middling: 'Did some of it',
  junior: 'Did a little',
  bluffer: 'Bluffer',
};

/** Every marked answer in a run, question by question. */
export function answersOf(state: RunState): QuestionAnswers[] {
  return state.questions.map((q) => {
    const cells = Object.values(state.cells).filter((c) => c.questionId === q.id);
    const answers = cells
      .flatMap((c): AnswerRow[] => {
        const who = state.candidates[c.candidateId];
        if (!who || c.state !== 'graded' || !c.grade || c.text === null) return [];
        return [{ id: c.candidateId, round: c.round, kind: who.kind, ability: who.ability, text: c.text, score: c.grade.score, quote: c.grade.quote || null, reason: c.grade.reason }];
      })
      .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id, 'en', { numeric: true }));
    const strong = answers.find((a) => a.kind === 'capable');
    const bluff = answers.find((a) => a.kind === 'bluffer');
    return {
      id: q.id,
      number: q.id.slice(1),
      text: q.text,
      planted: q.source === 'control',
      out: state.droppedIn[q.id] ?? null,
      answers,
      lost: cells.filter((c) => c.state === 'lost').length,
      pair: strong && bluff ? { strong, bluff } : null,
    };
  });
}

/** Splits an answer around its quote so the quote can be marked in place. */
export function around(text: string, quote: string | null): [string, string, string] {
  const at = quote ? text.indexOf(quote) : -1;
  return at < 0 || !quote ? [text, '', ''] : [text.slice(0, at), quote, text.slice(at + quote.length)];
}
