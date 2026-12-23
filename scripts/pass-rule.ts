/** Applies the pass rule in docs/method-log.md to finished logs. Exits 1 if any run fails it.
 *  npx tsx scripts/pass-rule.ts runs/a.jsonl runs/b.jsonl */
import { readFileSync } from 'node:fs';
import type { RunEvent } from '../src/engine/events';
import { replay } from '../src/engine/reducer';

for (const path of process.argv.slice(2)) {
  const state = replay(readFileSync(path, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as RunEvent));
  const { outcome } = state;
  const verdict = !outcome ? 'not finished' : outcome.reliable ? 'pass' : `fail: ${outcome.doubts.join(', ')}`;
  console.log(`${verdict.padEnd(24)} ${state.role}${outcome ? `  lost ${outcome.lost}/${outcome.planned}` : ''}`);
  if (verdict !== 'pass') process.exitCode = 1;
}
