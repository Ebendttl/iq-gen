import { describe, expect, it } from 'vitest';
import { guideParts, readMarks, summaryOf } from '../src/ui/guideSteps';
import { STORY } from '../src/ui/story';

const steps = guideParts({ run: '/runs/x', film: true }).flatMap((p) => p.steps);

describe('the test guide', () => {
  it('names every step once', () => expect(new Set(steps.map((s) => s.id)).size).toBe(steps.length));
  it('links only to parts of the home page that exist', () => {
    const parts = steps.flatMap((s) => (s.go?.href.startsWith('/#') ? [s.go.href.slice(2)] : []));
    expect(parts.length).toBeGreaterThan(0);
    for (const id of parts) expect(STORY.map((s) => s.id)).toContain(id);
  });
  it('leaves the video out until there is one', () => {
    expect(guideParts({ run: '/runs/x', film: false }).flatMap((p) => p.steps).some((s) => s.id === 'film')).toBe(false);
  });
});

describe('answers kept in the browser', () => {
  it('survive nonsense', () => {
    for (const raw of [null, '', '{', '3', '"yes"', 'null']) expect(readMarks(raw)).toEqual({});
    expect(readMarks('{"title":"yes","say":"maybe","scan":"no"}')).toEqual({ title: 'yes', scan: 'no' });
  });
  it('make a summary that puts failures first', () => {
    const [a, b] = steps;
    expect(summaryOf(steps, { [a!.id]: 'yes', [b!.id]: 'no' })).toBe(
      `IQ Gen test guide: 1 of ${steps.length} matched\n\nDidn’t match:\n2. ${b!.name}\n\nNot tried yet: ${steps.length - 2}`,
    );
  });
});
