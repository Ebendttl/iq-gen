import type { RunEvent } from '../engine/events';
import sampleCsm from './sample-customer-success-manager.json';

export interface Recording {
  slug: string;
  /** `sample` is development data and must never be presented as a result. */
  kind: 'sample' | 'recorded';
  recordedOn: string;
  events: RunEvent[];
}

const ALL: Recording[] = [
  {
    slug: 'sample-customer-success-manager',
    kind: 'sample',
    recordedOn: '2026-12-23',
    events: sampleCsm as unknown as RunEvent[],
  },
];

/** Samples are for development and previews. A production build without a real
 *  recording fails here rather than shipping one. */
export function recordings(environment = process.env.VERCEL_ENV): Recording[] {
  if (environment !== 'production') return ALL;
  const real = ALL.filter((r) => r.kind === 'recorded');
  if (real.length === 0) throw new Error('No real recordings to ship. Sample data must not go to production.');
  return real;
}
