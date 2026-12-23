/** Turns a finished development log into sample data for the UI. Makes no model calls:
 *  only the closing step is recomputed, from marks already in the log.
 *  npx tsx scripts/make-sample.ts runs/x.jsonl src/recordings/sample-x.json */
import { readFileSync, writeFileSync } from 'node:fs';
import { MODELS } from '../src/engine/config';
import type { RunEvent } from '../src/engine/events';
import { memoryLog } from '../src/engine/log';
import { executeRun } from '../src/engine/run';

const [from, to] = process.argv.slice(2);
if (!from || !to) throw new Error('Usage: make-sample.ts <log.jsonl> <out.json>');
const events = readFileSync(from, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as RunEvent);
const start = events.find((e) => e.type === 'run.started');
if (!start) throw new Error('Not a run log');
const kept = events.filter((e) => e.type !== 'run.finished');
const log = memoryLog(kept);
await executeRun(log, { plan: MODELS, call: () => Promise.reject(new Error('This log is not finished; a model call would be needed.')) }, start.data);
const out = await log.read();
// The recomputed step keeps the time the run really ended.
out[out.length - 1]!.at = events[events.length - 1]!.at;
writeFileSync(to, JSON.stringify(out));
console.log(`${out.length} events`);
