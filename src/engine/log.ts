import type { EventBody, EventLog, EventType, RunEvent } from './events';

/** In-memory log. `onAppend` lets the CLI mirror it to a file. */
export function memoryLog(existing: readonly RunEvent[] = [], onAppend?: (event: RunEvent) => void): EventLog {
  const events = [...existing];
  const byKey = new Map(events.map((e) => [e.key, e]));
  return {
    async read(afterSeq = 0) {
      return events.filter((e) => e.seq > afterSeq);
    },
    async append<T extends EventType>(key: string, type: T, data: EventBody[T]) {
      type Stored = Extract<RunEvent, { type: T }>;
      const found = byKey.get(key);
      if (found) return found as Stored;
      const event = { seq: events.length + 1, key, type, at: new Date().toISOString(), data } as unknown as Stored;
      events.push(event);
      byKey.set(key, event);
      onAppend?.(event);
      return event;
    },
  };
}
