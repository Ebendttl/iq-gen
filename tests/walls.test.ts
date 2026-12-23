import { describe, expect, it } from 'vitest';
import { recordings } from '../src/recordings';
import { wallsOf } from '../src/replay/walls';
import { cleanRole, ROLE_LENGTH } from '../src/ui/role';
import { THEME_SCRIPT } from '../src/ui/theme';

const walls = wallsOf(recordings('preview')[0]!.events);

describe('walls', () => {
  it('stands up all eight questions, weakest first', () => {
    expect(walls).toHaveLength(8);
    const order = walls.map((w) => w.separation ?? 0);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('uses only round 1, where every question met the same ten candidates', () => {
    for (const w of walls) {
      expect(w.marks.length).toBeLessThanOrEqual(10);
      expect(w.marks.every((m) => m.score >= 0 && m.score <= 10)).toBe(true);
      expect(w.marks.filter((m) => m.bluffer).every((m) => m.ability === 0)).toBe(true);
    }
  });

  it('says what became of each question', () => {
    expect(walls.filter((w) => w.planted)).toHaveLength(2);
    expect(walls.filter((w) => w.out === null)).toHaveLength(3);
  });

  it('starts each line at the ability-0 end of the curve and never leaves the scale', () => {
    for (const w of walls) {
      expect(w.start).toBe(w.line[0]!.score);
      expect(w.line.every((p) => p.score >= 0 && p.score <= 10)).toBe(true);
    }
  });
});

describe('job titles from links, speech and clicks', () => {
  it('keeps plain titles and drops markup', () => {
    expect(cleanRole('Site Reliability Engineer')).toBe('Site Reliability Engineer');
    expect(cleanRole('"><script>x</script>')).not.toMatch(/[<>"]/);
    expect(cleanRole('a'.repeat(200))).toHaveLength(ROLE_LENGTH);
  });
});

describe('the script that restores a theme', () => {
  const run = (saved: string | null) => {
    const dataset: Record<string, string> = {};
    new Function('localStorage', 'document', THEME_SCRIPT)({ getItem: () => saved }, { documentElement: { dataset } });
    return dataset;
  };
  it('applies a saved theme and ignores anything it does not know', () => {
    expect(run('{"ink":"blue","view":"scanner"}')).toEqual({ ink: 'blue', view: 'scanner' });
    expect(run('{"ink":"red","view":"x"}')).toEqual({});
    expect(run('not json')).toEqual({});
    expect(run(null)).toEqual({});
  });
});
