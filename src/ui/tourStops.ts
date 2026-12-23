/** What the tour shows, what it remembers, and where its card goes. No DOM here, so all of it can be tested. */

export interface Stop {
  id: string;
  title: string;
  body: string;
  /** The tour version that added this stop. Raise TOUR_VERSION when adding one, and returning visitors are told. */
  since: number;
}

export const TOUR_VERSION = 1;

export const STOPS: readonly Stop[] = [
  { id: 'title', since: 1, title: 'Start with a job title', body: 'Type it, say it, or fill in the bubbles. You can’t start your own run yet, so the rest of the page shows a sample one.' },
  { id: 'questions', since: 1, title: 'Eight questions, two planted', body: 'IQ Gen writes six and slips in two weak ones on purpose. If a planted question does well, that run can’t be trusted.' },
  { id: 'marking', since: 1, title: 'The marker is blind', body: 'Each bubble is one answer. Brighter is a higher mark. The marker isn’t told who is bluffing, or which questions were planted.' },
  { id: 'plot', since: 1, title: 'Good questions climb', body: 'The coloured marks are bluffers. A useful question has them low and experienced people high. Red pencil strikes out the rest.' },
  { id: 'walls', since: 1, title: 'Look at one question', body: 'Pick a number to single out its wall, or drag to turn them. A cliff separates people. A flat wall doesn’t.' },
  { id: 'left', since: 1, title: 'What’s left standing', body: 'The questions that lasted, with how sure the test is about each one. If it can’t choose between them, it says so.' },
  { id: 'tools', since: 1, title: 'Make it yours', body: 'Change the ink, switch to the dark scanner view, or turn on the pencil sounds. The tour stays here whenever you want it.' },
];

export interface Memory {
  /** Index of the stop the visitor was on. */
  at: number;
  finished: boolean;
  /** They closed the invitation without starting. */
  declined: boolean;
  version: number;
}

export type Greeting = { kind: 'new' } | { kind: 'resume'; at: number } | { kind: 'news'; stops: Stop[] };

export function readMemory(raw: string | null, count = STOPS.length): Memory | null {
  try {
    const m = JSON.parse(raw ?? 'null') as Partial<Memory> | null;
    if (!m || typeof m !== 'object' || !Number.isInteger(m.at) || !Number.isInteger(m.version)) return null;
    return { at: Math.max(0, Math.min(count - 1, m.at!)), finished: m.finished === true, declined: m.declined === true, version: m.version! };
  } catch {
    return null;
  }
}

/** Who gets greeted, and how. Null means leave them alone. */
export function greetingFor(memory: Memory | null, stops: readonly Stop[] = STOPS, version = TOUR_VERSION): Greeting | null {
  if (!memory) return { kind: 'new' };
  if (memory.finished && memory.version < version) {
    const fresh = stops.filter((s) => s.since > memory.version);
    return fresh.length ? { kind: 'news', stops: fresh } : null;
  }
  if (memory.finished || memory.declined) return null;
  return memory.at > 0 ? { kind: 'resume', at: memory.at } : { kind: 'new' };
}

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Puts the card beside its target, or wherever covers least of it. Never off the screen. */
export function cardSpot(target: Box, card: { width: number; height: number }, view: { width: number; height: number }, gap = 14): { left: number; top: number } {
  const right = target.left + target.width;
  const bottom = target.top + target.height;
  const clampX = (x: number) => Math.max(12, Math.min(view.width - card.width - 12, x));
  const clampY = (y: number) => Math.max(12, Math.min(view.height - card.height - 12, y));
  const middle = target.top + target.height / 2 - card.height / 2;
  const spots = [
    { left: target.left, top: bottom + gap },
    { left: target.left, top: target.top - card.height - gap },
    { left: target.left - card.width - gap, top: middle },
    { left: right + gap, top: middle },
    { left: target.left, top: view.height },
    { left: target.left, top: 0 },
  ].map(({ left, top }) => ({ left: clampX(left), top: clampY(top) }));
  const covered = ({ left, top }: { left: number; top: number }) =>
    Math.max(0, Math.min(right, left + card.width) - Math.max(target.left, left)) * Math.max(0, Math.min(bottom, top + card.height) - Math.max(target.top, top));
  return spots.reduce((best, spot) => (covered(spot) < covered(best) ? spot : best));
}
