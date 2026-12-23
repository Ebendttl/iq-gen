/** Prints the report for saved logs, finished or not: npx tsx scripts/peek.ts runs/x.jsonl */
import { readFileSync } from 'node:fs';
import type { RunEvent } from '../src/engine/events';
import { replay } from '../src/engine/reducer';
import { report } from './report';

for (const path of process.argv.slice(2)) {
  const events = readFileSync(path, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as RunEvent);
  console.log(report(replay(events), events));
  for (const e of events) if (e.type === 'answers.failed' || e.type === 'grades.failed') console.log(`  ${e.key}: ${e.data.error.slice(0, 120)}`);
}
