import type { RunEvent } from '../engine/events';
import type { RunState } from '../engine/reducer';

export const longDate = (iso: string): string => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

export const modelsOf = (state: RunState): string => [...new Set(Object.values(state.models ?? {}).map((m) => m.id))].join(' and ');

/** From the first candidate to the last mark, rounded to the minute. Writing the questions is a separate step. */
export function tookOf(events: readonly RunEvent[]): string | null {
  const start = events.find((e) => e.type === 'round.started');
  const end = events.find((e) => e.type === 'run.finished');
  if (!start || !end) return null;
  const minutes = Math.max(1, Math.round((Date.parse(end.at) - Date.parse(start.at)) / 60_000));
  return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
}
