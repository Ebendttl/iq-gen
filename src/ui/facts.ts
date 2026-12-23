import type { RunState } from '../engine/reducer';

export const longDate = (iso: string): string => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

export const modelsOf = (state: RunState): string => [...new Set(Object.values(state.models ?? {}).map((m) => m.id))].join(' and ');

/** Wall-clock time, rounded to the minute. */
export function tookOf(state: RunState): string | null {
  if (!state.startedAt || !state.finishedAt) return null;
  const minutes = Math.max(1, Math.round((Date.parse(state.finishedAt) - Date.parse(state.startedAt)) / 60_000));
  return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
}
