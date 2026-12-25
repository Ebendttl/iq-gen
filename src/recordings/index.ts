import type { RunEvent } from '../engine/events';
import customerSuccess from './customer-success-manager.json';
import nurse from './paediatric-nurse.json';
import sampleCsm from './sample-customer-success-manager.json';
import reliability from './site-reliability-engineer.json';

export interface Recording {
  slug: string;
  /** `sample` is development data and must never be presented as a result. */
  kind: 'sample' | 'recorded';
  recordedOn: string;
  events: RunEvent[];
}

const recorded = (slug: string, events: unknown): Recording => ({ slug, kind: 'recorded', recordedOn: '2026-12-24', events: events as RunEvent[] });

/** The run the demo film was shot from, before there were results. Only the film uses it. */
export const FILM_SAMPLE: Recording = {
  slug: 'sample-customer-success-manager',
  kind: 'sample',
  recordedOn: '2026-12-23',
  events: sampleCsm as unknown as RunEvent[],
};

/** All three jobs the method was tested on, passes and failures alike. The home page plays the first. */
const ALL: Recording[] = [
  recorded('site-reliability-engineer', reliability),
  recorded('paediatric-nurse', nurse),
  recorded('customer-success-manager', customerSuccess),
  FILM_SAMPLE,
];

/** Real runs once there are any. Until then, samples, which every view must label as such:
 *  tests/labels.test.tsx fails if one of them stops doing so. */
export function recordings(all: Recording[] = ALL): Recording[] {
  const real = all.filter((r) => r.kind === 'recorded');
  return real.length > 0 ? real : all;
}
