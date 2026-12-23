/** Runs the engine from the command line.
 *  npm run engine -- --role "Nurse" [--role "Chef"] [--seed s] [--question "..."] [--control "..." --control "..."]
 *    [--write id] [--inventory id] [--answer id] [--grade id] [--grade-thinking low]
 *    [--rpm model=5] [--concurrency 8] [--resume runs/x.jsonl] */
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { MODELS, type ModelPlan, type Thinking } from '../src/engine/config';
import type { RunEvent } from '../src/engine/events';
import { createGemini } from '../src/engine/gemini';
import { memoryLog } from '../src/engine/log';
import { replay } from '../src/engine/reducer';
import { executeRun } from '../src/engine/run';
import { report } from './report';

const { values: args } = parseArgs({
  options: {
    role: { type: 'string', multiple: true, default: [] },
    seed: { type: 'string', default: 'a' },
    question: { type: 'string' },
    control: { type: 'string', multiple: true, default: [] },
    attempts: { type: 'string' },
    write: { type: 'string' },
    inventory: { type: 'string' },
    answer: { type: 'string' },
    grade: { type: 'string' },
    'grade-thinking': { type: 'string' },
    rpm: { type: 'string', multiple: true, default: [] },
    concurrency: { type: 'string' },
    resume: { type: 'string', multiple: true, default: [] },
    quiet: { type: 'boolean', default: false },
  },
});

if (existsSync('.env')) process.loadEnvFile('.env');
const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) throw new Error('Set GEMINI_API_KEY in .env');

const readLog = (path: string) => readFileSync(path, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as RunEvent);
const startOf = (events: RunEvent[]) => events.find((e) => e.type === 'run.started')?.data;

const jobs = [
  ...args.role.map((role) => ({
    role,
    path: `runs/${role.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}-${args.seed}-${Date.now()}.jsonl`,
    existing: [] as RunEvent[],
  })),
  ...args.resume.map((path) => {
    const existing = readLog(path);
    return { role: startOf(existing)?.role ?? '', path, existing };
  }),
];
if (jobs.length === 0) throw new Error('Pass --role or --resume');

// A resumed run keeps its models unless told otherwise. Each event records the model really used.
const base = jobs.map((j) => startOf(j.existing)?.models).find(Boolean) ?? MODELS;
const plan: ModelPlan = {
  write: { ...base.write, id: args.write ?? base.write.id },
  inventory: { ...base.inventory, id: args.inventory ?? base.inventory.id },
  answer: { ...base.answer, id: args.answer ?? base.answer.id },
  grade: { ...base.grade, id: args.grade ?? base.grade.id, thinking: (args['grade-thinking'] as Thinking) ?? base.grade.thinking },
};

mkdirSync('runs', { recursive: true });
const t0 = performance.now();
const say = (line: string) => args.quiet || console.error(`${((performance.now() - t0) / 1000).toFixed(1).padStart(6)}s  ${line}`);

// One client, so runs side by side share the same rate limits.
const model = createGemini({
  apiKey,
  plan,
  rpm: Object.fromEntries(args.rpm.map((r) => [r.split('=')[0], Number(r.split('=')[1])])),
  onRetry: (note) => say(`retry: ${note}`),
  ...(args.attempts ? { maxAttempts: Number(args.attempts) } : {}),
  ...(args.concurrency ? { concurrency: Number(args.concurrency) } : {}),
});

await Promise.all(
  jobs.map(async ({ role, path, existing }) => {
    const log = memoryLog(existing, (event) => {
      appendFileSync(path, `${JSON.stringify(event)}\n`);
      say(`${role}: ${event.key}`);
    });
    try {
      await executeRun(log, model, { role, seed: args.seed, visitorQuestion: args.question ?? null, ...(args.control.length ? { controls: args.control } : {}) });
      const events = await log.read();
      console.log(`${report(replay(events), events)}\nlog: ${path}`);
    } catch (error) {
      console.error(`\n${role} stopped: ${error instanceof Error ? error.message : String(error)}\nResume with --resume ${path}`);
      process.exitCode = 1;
    }
  }),
);
