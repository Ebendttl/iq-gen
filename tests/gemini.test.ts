import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createGemini } from '../src/engine/gemini';

const ok = (value: unknown) =>
  new Response(
    JSON.stringify({
      status: 'completed',
      steps: [{ type: 'thought' }, { type: 'model_output', content: [{ type: 'text', text: JSON.stringify(value) }] }],
      usage: { total_input_tokens: 1000, total_output_tokens: 100, total_thought_tokens: 100 },
    }),
  );
const fail = (status: number, retryAfter?: number) =>
  new Response('{"error":{"message":"no"}}', { status, headers: retryAfter ? { 'retry-after': String(retryAfter) } : {} });

function client(replies: (() => Response)[]) {
  const send = vi.fn(async () => (replies.length > 1 ? replies.shift()! : replies[0]!)());
  return { send, model: createGemini({ apiKey: 'k', fetch: send as unknown as typeof fetch, maxAttempts: 3 }) };
}
const request = { job: 'answer' as const, system: 's', input: 'i', schema: z.object({ n: z.number() }) };

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());
const settle = async <T>(p: Promise<T>) => {
  const caught = p.then((v) => ({ v }), (e: Error) => ({ e }));
  await vi.runAllTimersAsync();
  return caught as Promise<{ v?: T; e?: Error }>;
};

describe('gemini client', () => {
  it('prices thinking as output', async () => {
    const { v } = await settle(client([() => ok({ n: 1 })]).model.call(request));
    expect(v!.value).toEqual({ n: 1 });
    expect(v!.usage.costUsd).toBeCloseTo((1000 * 0.3 + 200 * 2.5) / 1e6);
  });
  it('retries server errors and unusable output, then gives up', async () => {
    const good = client([() => fail(503), () => ok({ n: 'wrong' }), () => ok({ n: 2 })]);
    expect((await settle(good.model.call(request))).v!.usage.attempts).toBe(3);
    const bad = client([() => fail(503)]);
    expect((await settle(bad.model.call(request))).e!.message).toContain('503');
    expect(bad.send).toHaveBeenCalledTimes(3);
  });
  it('waits out rate limits without using up attempts', async () => {
    const { model } = client([...Array.from({ length: 6 }, () => () => fail(429, 10)), () => ok({ n: 3 })]);
    expect((await settle(model.call(request))).v!.value).toEqual({ n: 3 });
  });
  it('stops at once when a daily quota is gone or the request is wrong', async () => {
    for (const reply of [() => fail(429, 40_000), () => fail(400)]) {
      const { model, send } = client([reply]);
      expect((await settle(model.call(request))).e).toBeDefined();
      expect(send).toHaveBeenCalledTimes(1);
    }
  });
});
