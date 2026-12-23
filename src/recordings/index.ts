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

/** Real runs once there are any. Until then, samples, which every view must label as such:
 *  tests/labels.test.tsx fails if one of them stops doing so. */
export function recordings(all: Recording[] = ALL): Recording[] {
  const real = all.filter((r) => r.kind === 'recorded');
  return real.length > 0 ? real : all;
}
