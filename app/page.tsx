import Link from 'next/link';
import { recordings } from '../src/recordings';
import { NameGrid } from '../src/ui/NameGrid';
import { Replay } from '../src/ui/Replay';

const longDate = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

export default function Home() {
  const run = recordings()[0]!;
  const start = run.events.find((e) => e.type === 'run.started')!.data;
  const models = [...new Set(Object.values(start.models).map((m) => m.id))].join(' and ');
  const notice =
    run.kind === 'sample'
      ? `Sample data, not a result. A development run from ${longDate(run.recordedOn)}, using ${models}.`
      : `Recorded on ${longDate(run.recordedOn)}, using ${models}.`;

  return (
    <>
      <a className="skip" href="#run">
        Skip to the sample run
      </a>
      <header className="top">
        <Link className="top__name" href="/">
          IQ Gen
        </Link>
        <nav aria-label="Site">
          <Link href="/method">Method</Link>
          <a href="https://github.com/Ebendttl/iq-gen">Code</a>
        </nav>
      </header>
      <main>
        <section className="hero" aria-labelledby="title">
          <div className="hero__words">
            <h1 id="title">Interview questions, marked like an exam</h1>
            <p>
              IQ Gen writes eight questions for a job, then puts them to simulated candidates. Some have done the work. Some only sound like it. Questions
              that can’t tell them apart are struck out.
            </p>
            <a className="button" href="#run">
              Watch a sample run
            </a>
            <p className="hero__note">Still being tested. No results are published yet, and you can’t start your own run yet.</p>
          </div>
          <NameGrid initial={start.role} />
        </section>
        <Replay events={run.events} notice={notice} sample={run.kind === 'sample'} />
      </main>
      <footer className="foot">
        <p>The candidates are simulated. This is not validated hiring science, and IQ Gen never scores real applicants.</p>
        <Link href="/method">Method and results: pending</Link>
      </footer>
    </>
  );
}
