import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import Method from '../app/method/page';
import Home from '../app/page';
import RunPage from '../app/runs/[slug]/page';
import { replay } from '../src/engine/reducer';
import { recordings } from '../src/recordings';
import { results, tally } from '../src/replay/results';
import { tookOf } from '../src/ui/facts';

const jobs = results();

describe('the published results', () => {
  it('are every job that was run, and all of it real', () => {
    expect(recordings().map((r) => r.kind)).toEqual(['recorded', 'recorded', 'recorded']);
    expect(jobs.every((j) => j.marked === 130 && j.lost === 0)).toBe(true);
  });
  it('say a job passed only if no planted question reached the final', () => {
    for (const j of jobs) {
      expect(j.planted).toHaveLength(2);
      expect(j.passed).toBe(j.planted.every((p) => p.out !== null));
    }
    expect(tally(jobs)).toBe('one job out of three');
  });
  it('are on the method page in full, failures included', () => {
    const html = renderToStaticMarkup(<Method />);
    for (const j of jobs) for (const p of j.planted) expect(html).toContain(`${p.separation!.toFixed(2)}, from ${p.low.toFixed(2)} to ${p.high.toFixed(2)}`);
    expect(html.match(/Didn’t pass/g)).toHaveLength(jobs.filter((j) => !j.passed).length);
    // The words written round the figures hold only while the runs say this.
    expect(jobs.filter((j) => j.planted.some((p) => p.text.includes('strengths') && p.out === null))).toHaveLength(2);
  });
  it('are admitted on the home page, which plays the job that passed', () => {
    const html = renderToStaticMarkup(<Home />);
    expect(jobs[0]!.passed).toBe(true);
    expect(html.match(/one job out of three/g)).toHaveLength(2);
    expect(html).toContain('Most runs didn’t pass');
  });
  it('mark a planted question that survived on its run’s own page', async () => {
    for (const j of jobs) {
      const html = renderToStaticMarkup(await RunPage({ params: Promise.resolve({ slug: j.slug }) }));
      expect(html.includes('This run is marked unreliable')).toBe(!j.passed);
      expect(html.includes('<small>Planted to fail</small>')).toBe(!j.passed);
    }
  });
  it('time the testing, not the night a run spent waiting for its quota', () => {
    for (const r of recordings()) {
      expect(tookOf(r.events)).toBe('10 minutes');
      const s = replay(r.events);
      expect(Date.parse(s.finishedAt!) - Date.parse(s.startedAt!)).toBeGreaterThan(20 * 3600_000);
    }
  });
});
