import { replay } from '../src/engine/reducer';
import { recordings } from '../src/recordings';
import { results, tally } from '../src/replay/results';
import { wallsOf } from '../src/replay/walls';
import { filmNote } from '../src/film/ready';
import { longDate, modelsOf } from '../src/ui/facts';
import { Hero } from '../src/ui/Hero';
import { Next } from '../src/ui/Next';
import { Outcome } from '../src/ui/Outcome';
import { Replay } from '../src/ui/Replay';
import { SiteFooter } from '../src/ui/SiteFooter';
import { Tour } from '../src/ui/Tour';
import { Walls } from '../src/ui/Walls';
import { Wayfinding } from '../src/ui/Wayfinding';

export default function Home() {
  const run = recordings()[0]!;
  const sample = run.kind === 'sample';
  const final = replay(run.events);
  const jobs = results();
  const recorded = `${longDate(run.recordedOn)}, using ${modelsOf(final)}.`;

  return (
    <>
      <a className="skip" href="#run">
        Skip to the run
      </a>
      <main>
        <Hero role={final.role} verdict={tally(jobs)} />
        <Replay events={run.events} notice={sample ? `A development run from ${recorded}` : `Recorded on ${recorded}`} sample={sample} />
        <Walls walls={wallsOf(run.events)} sample={sample} />
        <Outcome final={final} sample={sample} rest={jobs.filter((j) => j.slug !== run.slug)} />
        <Next run={`/runs/${run.slug}`} answers={final.totals.graded} film={filmNote()} />
      </main>
      <SiteFooter home />
      <Wayfinding />
      <Tour />
    </>
  );
}
