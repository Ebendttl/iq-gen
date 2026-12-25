import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import Demo from '../app/demo/page';
import GuidePage from '../app/guide/page';
import Method from '../app/method/page';
import NotFound from '../app/not-found';
import Home from '../app/page';
import RunPage from '../app/runs/[slug]/page';
import { recordings } from '../src/recordings';
import { Next } from '../src/ui/Next';
import { Player } from '../src/ui/Player';
import { STORY } from '../src/ui/story';
import { bubbleSheet } from '../src/ui/wordmark';

const { slug } = recordings()[0]!;
const pages = {
  home: async () => <Home />,
  run: () => RunPage({ params: Promise.resolve({ slug }) }),
  method: async () => <Method />,
  demo: async () => <Demo />,
  guide: async () => <GuidePage />,
  'not found': async () => <NotFound />,
};
const hrefs = (html: string) => [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]!);

describe('every page ends the same way', () => {
  for (const [name, page] of Object.entries(pages)) {
    it(`${name} has one footer that leads everywhere and says what this is not`, async () => {
      const html = renderToStaticMarkup(await page());
      expect(html.match(/<footer/g)).toHaveLength(1);
      const footer = html.slice(html.indexOf('<footer'));
      expect(hrefs(footer)).toEqual(expect.arrayContaining(['/', `/runs/${slug}`, '/method', '/demo', '/guide', '#top']));
      expect(footer).toContain('This is not validated hiring science');
      expect(html).toContain('id="top"');
      expect(html).not.toContain('github.com');
      // Answers use such words themselves, and the film really was shot from a sample.
      if (name !== 'run' && name !== 'demo') expect(html).not.toMatch(/pending|still being tested|sample run/i);
    });
  }
});

describe('the parts of the story', () => {
  it('are all on the home page, once each and in order', () => {
    const html = renderToStaticMarkup(<Home />);
    const at = STORY.map(({ id }) => {
      expect(html.split(` id="${id}"`)).toHaveLength(2);
      return html.indexOf(` id="${id}"`);
    });
    expect(at).toEqual([...at].sort((a, b) => a - b));
  });
});

describe('question nine', () => {
  it('offers the film only once there is one', () => {
    const with_ = (film: string | null) => hrefs(renderToStaticMarkup(<Next run="/runs/x" answers={3} film={film} />));
    expect(with_(null)).toEqual(['/runs/x', '/method']);
    expect(with_('One minute.')).toEqual(['/runs/x', '/demo', '/method']);
  });
});

describe('the video', () => {
  it('can be played before any script has loaded', () => {
    const html = renderToStaticMarkup(<Player />);
    expect(html).toMatch(/<video[^>]* controls/);
    expect(html).not.toContain('Play</button>');
  });
});

describe('the name in bubbles', () => {
  it('fits its lines with an empty bubble all round', () => {
    for (const lines of [['IQ GEN'], ['IQ', 'GEN']]) {
      const { columns, rows, marks } = bubbleSheet(lines);
      expect(marks.length).toBeGreaterThan(40);
      for (const [c, r] of marks) {
        expect(c).toBeGreaterThan(0);
        expect(c).toBeLessThan(columns - 1);
        expect(r).toBeGreaterThan(0);
        expect(r).toBeLessThan(rows - 1);
      }
    }
  });
});
