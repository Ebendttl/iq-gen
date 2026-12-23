import { z } from 'zod';
import { LIMITS, MODELS, priceOf, type ModelPlan } from './config';
import { ModelError, type Model, type ModelReply, type ModelRequest } from './model';
import { toModelSchema } from './schemas';

const URL_ = 'https://generativelanguage.googleapis.com/v1beta/interactions';

const Reply = z.object({
  status: z.string(),
  steps: z
    .array(z.object({ type: z.string(), content: z.array(z.object({ type: z.string(), text: z.string().optional() })).optional() }))
    .default([]),
  usage: z
    .object({
      total_input_tokens: z.number().default(0),
      total_output_tokens: z.number().default(0),
      total_thought_tokens: z.number().default(0),
    })
    .optional(),
});

/** Limits how many calls are in flight at once. */
function gate(max: number) {
  let active = 0;
  const waiting: (() => void)[] = [];
  return async <T>(work: () => Promise<T>): Promise<T> => {
    if (active >= max) await new Promise<void>((go) => waiting.push(go));
    else active++;
    try {
      return await work();
    } finally {
      const next = waiting.shift();
      if (next) next();
      else active--;
    }
  };
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export interface GeminiOptions {
  apiKey: string;
  plan?: ModelPlan;
  maxAttempts?: number;
  concurrency?: number;
  onRetry?: (note: string) => void;
  fetch?: typeof fetch;
}

export function createGemini(options: GeminiOptions): Model {
  const { apiKey, plan = MODELS, maxAttempts = LIMITS.maxAttempts, onRetry } = options;
  const send = options.fetch ?? fetch;
  const throttled = gate(options.concurrency ?? LIMITS.concurrency);

  async function attempt<T>(request: ModelRequest<T>, n: number): Promise<ModelReply<T>> {
    const choice = plan[request.job];
    const started = performance.now();
    let response: Response;
    let body: string;
    try {
      response = await send(URL_, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey, 'Api-Revision': '2026-05-20' },
        signal: AbortSignal.timeout(choice.timeoutMs),
        body: JSON.stringify({
          model: choice.id,
          store: false,
          system_instruction: request.system,
          input: request.input,
          generation_config: { thinking_level: choice.thinking, max_output_tokens: choice.maxOutputTokens },
          response_format: { type: 'text', mime_type: 'application/json', schema: toModelSchema(request.schema) },
        }),
      });
      body = await response.text();
    } catch (error) {
      throw new ModelError(`${choice.id}: ${error instanceof Error ? error.name : 'network error'}`, true, n);
    }
    if (!response.ok) {
      const retryable = response.status === 429 || response.status === 408 || response.status >= 500;
      const detail = /"message"\s*:\s*"([^"]{0,200})/.exec(body)?.[1] ?? '';
      const error = new ModelError(`${choice.id}: HTTP ${response.status} ${detail}`, retryable, n);
      const after = Number(response.headers.get('retry-after'));
      if (after > 0) Object.assign(error, { retryAfterMs: after * 1000 });
      throw error;
    }
    let value: T;
    let usage;
    try {
      const reply = Reply.parse(JSON.parse(body));
      if (reply.status !== 'completed') throw new Error(`status ${reply.status}`);
      const text = reply.steps
        .filter((s) => s.type === 'model_output')
        .flatMap((s) => s.content ?? [])
        .map((c) => c.text ?? '')
        .join('');
      value = request.schema.parse(JSON.parse(text));
      usage = reply.usage;
    } catch (error) {
      throw new ModelError(`${choice.id}: unusable output (${String(error).slice(0, 200)})`, true, n);
    }
    const inputTokens = usage?.total_input_tokens ?? 0;
    const outputTokens = (usage?.total_output_tokens ?? 0) + (usage?.total_thought_tokens ?? 0);
    const price = priceOf(choice.id, new Date());
    return {
      value,
      usage: {
        model: choice.id,
        inputTokens,
        outputTokens,
        latencyMs: Math.round(performance.now() - started),
        attempts: n,
        costUsd: price && (inputTokens * price.input + outputTokens * price.output) / 1e6,
      },
    };
  }

  return {
    plan,
    async call(request) {
      for (let n = 1; ; n++) {
        try {
          // The slot is released while backing off, so one busy model does not stall the rest.
          return await throttled(() => attempt(request, n));
        } catch (error) {
          if (!(error instanceof ModelError) || !error.retryable || n >= maxAttempts) throw error;
          const hinted = (error as { retryAfterMs?: number }).retryAfterMs ?? 0;
          const backoff = Math.min(20_000, 800 * 2 ** (n - 1));
          // 503s carry a flat 30s hint but usually clear sooner; obey it only for rate limits.
          const wait = error.message.includes('HTTP 429') ? Math.max(hinted, backoff) : backoff;
          onRetry?.(`${request.job} attempt ${n}: ${error.message}`);
          await sleep(wait * (0.7 + Math.random() * 0.6));
        }
      }
    },
  };
}
