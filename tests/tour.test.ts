import { describe, expect, it } from 'vitest';
import { cardSpot, greetingFor, readMemory, STOPS, TOUR_VERSION, type Memory } from '../src/ui/tourStops';

const memory = (m: Partial<Memory>): Memory => ({ at: 0, finished: false, declined: false, version: 1, ...m });

describe('who the tour greets', () => {
  it('invites a first-time visitor', () => expect(greetingFor(null)).toEqual({ kind: 'new' }));
  it('offers to carry on where someone stopped', () => expect(greetingFor(memory({ at: 2 }))).toEqual({ kind: 'resume', at: 2 }));
  it('leaves alone anyone who finished or said no', () => {
    expect(greetingFor(memory({ finished: true, version: TOUR_VERSION }))).toBeNull();
    expect(greetingFor(memory({ declined: true, at: 3 }))).toBeNull();
  });
  it('tells a returning visitor only about what is new', () => {
    const added = { id: 'x', title: 'X', body: '', since: 2 };
    expect(greetingFor(memory({ finished: true }), [...STOPS, added], 2)).toEqual({ kind: 'news', stops: [added] });
    expect(greetingFor(memory({ finished: true }), STOPS, 2)).toBeNull();
  });
  it('never claims a stop is newer than the tour', () => expect(STOPS.every((s) => s.since <= TOUR_VERSION)).toBe(true));
});

describe('what the tour remembers', () => {
  it('ignores anything damaged and keeps the stop in range', () => {
    for (const raw of [null, 'x', '3', '{}', '{"at":"2","version":1}']) expect(readMemory(raw)).toBeNull();
    expect(readMemory('{"at":99,"version":1}')?.at).toBe(STOPS.length - 1);
  });
});

describe('where the card goes', () => {
  const card = { width: 366, height: 240 };
  const phone = { width: 390, height: 664 };
  it('goes under the target when there is room, else above', () => {
    expect(cardSpot({ left: 6, top: 6, width: 378, height: 200 }, card, phone).top).toBe(220);
    expect(cardSpot({ left: 6, top: 400, width: 378, height: 258 }, card, phone).top).toBe(146);
  });
  it('stays on the screen when the target fills it', () => {
    for (const view of [phone, { width: 320, height: 568 }, { width: 844, height: 390 }, { width: 1255, height: 542 }]) {
      const c = { width: Math.min(400, view.width - 24), height: 240 };
      const { left, top } = cardSpot({ left: 6, top: 6, width: view.width - 12, height: view.height - 12 }, c, view);
      expect(left).toBeGreaterThanOrEqual(12);
      expect(top).toBeGreaterThanOrEqual(12);
      expect(left + c.width).toBeLessThanOrEqual(view.width - 12);
      expect(top + c.height).toBeLessThanOrEqual(view.height - 12);
    }
  });
});
