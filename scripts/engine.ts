/** Runs the engine from the command line.
 *  npm run engine -- --role "Site Reliability Engineer" [--seed s] [--question "..."] [--grade model-id] [--write model-id] [--resume runs/x.jsonl] */
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { MODELS, type ModelPlan } from '../src/engine/config';
import type { RunEvent } from '../src/engine/events';
import { createGemini } from '../src/engine/gemini';
import { memoryLog } from '../src/engine/log';
import { replay } from '../src/engine/reducer';
import { executeRun } from '../src/engine/run';
import { report } from './report';

const { values: args } = parseArgs({
  options: {
    role: { type: 'string' },
    seed: { type: 'string', default: 'a' },
    question: { type: 'string' },
    write: { type: 'string' },
    answer: { type: 'string' },
    grade: { type: 'string' },
    concurrency: { type: 'string' },
    resume: { type: 'string' },
    quiet: { type: 'boolean', default: false },
  },
});

if (existsSync('.env')) process.loadEnvFile('.env');
const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) throw new Error('Set GEMINI_API_KEY in .env');

const slug = (args.role ?? 'run').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40);
const path = args.resume ?? `runs/${slug}-${args.seed}-${Date.now()}.jsonl`;
mkdirSync('runs', { recursive: true });
const existing = args.resume
  ? readFileSync(args.resume, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as RunEvent)
  : [];
const started = existing.find((e) => e.type === 'run.started');
const role = started?.data.role ?? args.role;
if (!role) throw new Error('Pass --role or --resume');

const plan: ModelPlan = started?.data.models ?? {
  write: { ...MODELS.write, id: args.write ?? MODELS.write.id },
  answer: { ...MODELS.answer, id: args.answer ?? MODELS.answer.id },
  grade: { ...MODELS.grade, id: args.grade ?? MODELS.grade.id },
};
const t0 = performance.now();
const say = (line: string) => args.quiet || console.error(`${((performance.now() - t0) / 1000).toFixed(1).padStart(6)}s  ${line}`);

const log = memoryLog(existing, (event) => {
  appendFileSync(path, `${JSON.stringify(event)}\n`);
  say(event.key);
});
const model = createGemini({
  apiKey,
  plan,
  onRetry: (note) => say(`retry: ${note}`),
  ...(args.concurrency ? { concurrency: Number(args.concurrency) } : {}),
});

try {
  await executeRun(log, model, { role, seed: args.seed, visitorQuestion: args.question ?? null });
  console.log(report(replay(await log.read()), await log.read()));
} catch (error) {
  console.error(`\nStopped: ${error instanceof Error ? error.message : String(error)}`);
  console.error(`Resume with: npm run engine -- --resume ${path}`);
  process.exitCode = 1;
}
