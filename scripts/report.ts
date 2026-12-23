import type { RunEvent } from '../src/engine/events';
import type { RunState } from '../src/engine/reducer';
import { mean, spearman } from '../src/engine/stats';

const pct = (x: number) => (Number.isNaN(x) ? ' n/a' : x.toFixed(2));

export function report(state: RunState, events: RunEvent[]): string {
  const lines: string[] = [`\n${state.role}`, `models: ${Object.values(state.models ?? {}).map((m) => m.id).join(', ')}`, ''];
  const place = (id: string) => (state.droppedIn[id] ? `out r${state.droppedIn[id]}` : 'FINAL ');
  const rows = state.questions
    .map((q) => ({ q, r: state.results[q.id] }))
    .sort((a, b) => (state.droppedIn[b.q.id] ?? 9) - (state.droppedIn[a.q.id] ?? 9) || (b.r?.separation ?? 0) - (a.r?.separation ?? 0));
  for (const { q, r } of rows) {
    if (!r) continue;
    lines.push(
      `${place(q.id)}  ${pct(r.separation)} [${pct(r.interval.low)}, ${pct(r.interval.high)}]  capable ${r.capableMean.toFixed(1)} bluffer ${r.blufferMean.toFixed(1)}  n=${String(r.graded).padStart(2)}  ${q.source.padEnd(9)}  ${q.text}`,
    );
  }
  const graded = Object.values(state.cells).filter((c) => c.grade);
  const by = (kind: string) => graded.filter((c) => state.candidates[c.candidateId]?.kind === kind);
  lines.push('');
  for (const kind of ['capable', 'middling', 'junior', 'bluffer']) {
    const cells = by(kind);
    lines.push(`  ${kind.padEnd(9)} mean mark ${mean(cells.map((c) => c.grade!.score)).toFixed(1)}  words ${mean(cells.map((c) => c.text!.split(/\s+/).length)).toFixed(0)}  n=${cells.length}`);
  }
  const words = graded.map((c) => c.text!.split(/\s+/).length);
  lines.push(`  mark vs length (rank correlation): ${pct(spearman(graded.map((c) => c.grade!.score), words))}`);
  for (const c of state.outcome?.comparisons ?? []) {
    lines.push(`  ${c.a} vs ${c.b}: ${c.separable ? 'separable' : 'cannot be separated'} (difference ${pct(c.difference)} [${pct(c.interval.low)}, ${pct(c.interval.high)}])`);
  }
  const misquotes = events.flatMap((e) => (e.type === 'grades.ready' ? e.data.rejected : [])).length;
  const lost = Object.values(state.cells).filter((c) => c.state === 'lost').length;
  const seconds = state.startedAt && state.finishedAt ? (Date.parse(state.finishedAt) - Date.parse(state.startedAt)) / 1000 : NaN;
  const { calls, attempts, graded: marks, costUsd, unpriced } = state.totals;
  lines.push(
    '',
    `reliable: ${state.outcome?.reliable}   calls ${calls} (${attempts} attempts)   marks ${marks}   lost ${lost}   rejected marks ${misquotes}`,
    `cost $${costUsd.toFixed(3)}${unpriced ? ' plus unpriced models' : ''}   wall ${seconds.toFixed(0)}s`,
  );
  return lines.join('\n');
}
