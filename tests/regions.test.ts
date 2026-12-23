import { describe, expect, it } from 'vitest';
import { presetNamed } from '../src/engine/config';
import { liveAllowed } from '../src/server/regions';

describe('liveAllowed', () => {
  it('is off for the EEA, Switzerland and the UK on a free key', () => {
    for (const c of ['DE', 'IE', 'NO', 'IS', 'LI', 'CH', 'GB', 'gb', 'RE']) expect(liveAllowed(c, 'free')).toBe(false);
  });
  it('is on elsewhere', () => {
    for (const c of ['NG', 'US', 'CA', 'IN', 'BR']) expect(liveAllowed(c, 'free')).toBe(true);
  });
  it('is off when the country is unknown', () => {
    for (const c of [null, undefined, '', 'XX', 'T1']) expect(liveAllowed(c, 'free')).toBe(false);
  });
  it('is on everywhere once the key is paid', () => {
    expect(liveAllowed('GB', 'planned')).toBe(true);
  });
  it('rejects a misspelt preset instead of guessing', () => {
    expect(presetNamed('')).toBe('free');
    expect(() => presetNamed('plannd')).toThrow('Unknown MODEL_PRESET');
  });
});
