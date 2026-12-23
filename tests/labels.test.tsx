import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { replay } from '../src/engine/reducer';
import { recordings } from '../src/recordings';
import { wallsOf } from '../src/replay/walls';
import { Outcome } from '../src/ui/Outcome';
import { Replay } from '../src/ui/Replay';
import { Walls } from '../src/ui/Walls';
import RunPage from '../app/runs/[slug]/page';

const LABEL = 'Sample data, not a result';
const { events, slug, kind } = recordings()[0]!;
const views = {
  Replay: (sample: boolean) => <Replay events={events} notice="" sample={sample} />,
  Walls: (sample: boolean) => <Walls walls={wallsOf(events)} sample={sample} />,
  Outcome: (sample: boolean) => <Outcome final={replay(events)} sample={sample} />,
};

describe('sample data is public only with its label', () => {
  for (const [name, view] of Object.entries(views)) {
    it(`${name} shows the label on a sample and not on a real run`, () => {
      expect(renderToStaticMarkup(view(true))).toContain(LABEL);
      expect(renderToStaticMarkup(view(false))).not.toContain(LABEL);
    });
  }
  it('labels a sample run’s own page in its heading', async () => {
    const page = renderToStaticMarkup(await RunPage({ params: Promise.resolve({ slug }) }));
    const intro = page.slice(0, page.indexOf('</section>'));
    expect(intro.includes(LABEL)).toBe(kind === 'sample');
  });
});
