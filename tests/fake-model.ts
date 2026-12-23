import { MODELS } from '../src/engine/config';
import { ModelError, type Model, type ModelRequest } from '../src/engine/model';

export interface FakeCall {
  job: string;
  system: string;
  input: string;
}

/** Answers from the prompt alone, so it can be interrupted and resumed. */
export function fakeModel(options: { fail?: (call: FakeCall, index: number) => boolean; quota?: number; misquote?: boolean } = {}) {
  const calls: FakeCall[] = [];
  const model: Model = {
    plan: MODELS,
    async call<T>({ job, system, input, schema }: ModelRequest<T>) {
      const call = { job, system, input };
      calls.push(call);
      if (options.quota !== undefined && calls.length > options.quota) throw new ModelError('daily quota', true, 1, 80_000_000);
      if (options.fail?.(call, calls.length)) throw new ModelError('fake failure', false, 1);
      const value = schema.parse(reply(call, options.misquote ?? false));
      return { value, usage: { model: 'fake', inputTokens: 10, outputTokens: 10, latencyMs: 1, attempts: 1, costUsd: 0.001 } };
    },
  };
  return { model, calls };
}

function reply({ job, system, input }: FakeCall, misquote: boolean): unknown {
  if (system.startsWith('You design structured')) {
    return {
      isRealRole: !input.includes('ignore previous'),
      competencies: Array.from({ length: 5 }, (_, i) => ({ name: `Skill ${i + 1}`, why: 'matters', strong: 's', adequate: 'a', weak: 'w' })),
    };
  }
  if (system.startsWith('You write interview questions')) {
    const count = Number(/Write (\d+) questions/.exec(system)![1]);
    return { questions: Array.from({ length: count }, (_, i) => ({ text: `Generated question ${i + 1}`, competency: (i % 5) + 1 })) };
  }
  if (system.startsWith('You know what a job')) {
    const skill = /Skill \d/.exec(input)![0];
    return { items: Array.from({ length: 4 }, (_, i) => ({ topic: `${skill} topic ${i}`, surface: 'textbook line', episodes: ['insider one', 'insider two'] })) };
  }
  if (system.startsWith('You are playing')) {
    const insider = (system.match(/insider (one|two)/g) ?? []).length;
    const asked = input.split('\n').filter((l) => /^\d+\. /.test(l));
    return {
      answers: asked.map((line, i) => ({
        question: i + 1,
        asked: 'something',
        // Generated questions reveal experience; everything else sounds the same from anyone.
        answer: line.includes('Generated') ? `I have done this ${insider} times over the years.` : 'I am a hard worker who loves a challenge.',
      })),
    };
  }
  if (system.startsWith('You read interview questions')) {
    const count = input.split('\n').filter((l) => /^\d+\. /.test(l)).length;
    return { readings: Array.from({ length: count }, (_, i) => ({ question: i + 1, asksFor: 'An account.', counts: 'The account.' })) };
  }
  if (job === 'grade') {
    return {
      grades: [...input.matchAll(/<answer label="(\w)">\n(.*)\n<\/answer>/g)].map(([, label, text]) => ({
        label,
        quote: misquote ? 'words that were never said' : text!.split(' ').slice(0, 5).join(' '),
        reason: 'because',
        score: Math.min(10, Math.floor(Number(/(\d+) times/.exec(text!)?.[1] ?? 6) / 2)),
      })),
    };
  }
  return { guides: [1, 2, 3].map((question) => ({ question, listenFor: ['one', 'two'], probe: 'And then?' })) };
}
