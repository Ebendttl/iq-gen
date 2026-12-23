import type { z } from 'zod';
import type { Job, ModelPlan } from './config';

export interface Usage {
  model: string;
  inputTokens: number;
  /** Includes thinking, which is billed as output. */
  outputTokens: number;
  latencyMs: number;
  attempts: number;
  /** Null when the model has no listed price in config. */
  costUsd: number | null;
}

export interface ModelRequest<T> {
  job: Job;
  system: string;
  input: string;
  schema: z.ZodType<T>;
}

export interface ModelReply<T> {
  value: T;
  usage: Usage;
}

/** The only door to a model. Tests and replays supply their own. */
export interface Model {
  readonly plan: ModelPlan;
  call<T>(request: ModelRequest<T>): Promise<ModelReply<T>>;
}

export class ModelError extends Error {
  override name = 'ModelError';
  constructor(
    message: string,
    /** Whether the same request might succeed later. */
    readonly retryable: boolean,
    readonly attempts: number,
    /** How long the provider asked us to wait, if this was a rate limit. */
    readonly rateLimitedMs: number | null = null,
  ) {
    super(message);
  }

  /** The quota is used up. Nothing is wrong with the request, so the run should pause, not skip it. */
  get outOfQuota(): boolean {
    return this.rateLimitedMs !== null;
  }
}
