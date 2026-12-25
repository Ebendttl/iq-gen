import type { RunEvent } from '../engine/events';
import customerSuccess from './customer-success-manager.json';
import nurse from './paediatric-nurse.json';
import reliability from './site-reliability-engineer.json';

export interface Recording {
  slug: string;
  /** `sample` is development data and must never be presented as a result. */
  kind: 'sample' | 'recorded';
  recordedOn: string;
  events: RunEvent[];
}

const recorded = (slug: string, events: unknown): Recording => ({ slug, kind: 'recorded', recordedOn: '2026-12-24', events: events as RunEvent[] });

/** All three jobs the method was tested on, passes and failures alike. The home page plays the first. */
const ALL: Recording[] = [
  recorded('site-reliability-engineer', reliability),
  recorded('paediatric-nurse', nurse),
  recorded('customer-success-manager', customerSuccess),
];

/** Real runs once there are any. Until then, samples, which every view must label as such:
 *  tests/labels.test.tsx fails if one of them stops doing so. */
export function recordings(all: Recording[] = ALL): Recording[] {
  const real = all.filter((r) => r.kind === 'recorded');
  return real.length > 0 ? real : all;
}
