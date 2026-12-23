import Link from 'next/link';
import { replay } from '../src/engine/reducer';
import { recordings } from '../src/recordings';
import { wallsOf } from '../src/replay/walls';
import { longDate, modelsOf } from '../src/ui/facts';
import { Hero } from '../src/ui/Hero';
import { Outcome } from '../src/ui/Outcome';
import { Replay } from '../src/ui/Replay';
import { Tour } from '../src/ui/Tour';
import { Walls } from '../src/ui/Walls';

export default function Home() {
  const run = recordings()[0]!;
  const sample = run.kind === 'sample';
  const final = replay(run.events);
  const recorded = `${longDate(run.recordedOn)}, using ${modelsOf(final)}.`;

  return (
    <>
      <a className="skip" href="#run">
        Skip to the sample run
      </a>
      <main>
        <Hero role={final.role} />
        <Replay events={run.events} notice={sample ? `A development run from ${recorded}` : `Recorded on ${recorded}`} sample={sample} />
        <Walls walls={wallsOf(run.events)} sample={sample} />
        <Outcome final={final} sample={sample} more={`/runs/${run.slug}`} />
      </main>
      <footer className="foot">
        <p>The candidates are simulated. This is not validated hiring science, and IQ Gen never scores real applicants.</p>
        <nav aria-label="More">
          <Link href="/demo">Watch the video</Link>
          <Link href="/method">Method and results: pending</Link>
        </nav>
      </footer>
      <Tour />
    </>
  );
}
