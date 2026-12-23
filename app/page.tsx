import Link from 'next/link';
import { replay } from '../src/engine/reducer';
import { recordings } from '../src/recordings';
import { wallsOf } from '../src/replay/walls';
import { Hero } from '../src/ui/Hero';
import { Outcome } from '../src/ui/Outcome';
import { Replay } from '../src/ui/Replay';
import { Tour } from '../src/ui/Tour';
import { Walls } from '../src/ui/Walls';

const longDate = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

export default function Home() {
  const run = recordings()[0]!;
  const sample = run.kind === 'sample';
  const start = run.events.find((e) => e.type === 'run.started')!.data;
  const models = [...new Set(Object.values(start.models).map((m) => m.id))].join(' and ');
  const recorded = `${longDate(run.recordedOn)}, using ${models}.`;

  return (
    <>
      <a className="skip" href="#run">
        Skip to the sample run
      </a>
      <main>
        <Hero role={start.role} />
        <Replay events={run.events} notice={sample ? `A development run from ${recorded}` : `Recorded on ${recorded}`} sample={sample} />
        <Walls walls={wallsOf(run.events)} sample={sample} />
        <Outcome final={replay(run.events)} sample={sample} />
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
