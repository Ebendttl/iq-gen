'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { readMarks, summaryOf, type Mark, type Marks, type Part } from './guideSteps';
import styles from './guide.module.css';

const KEY = 'iq-gen-guide';

/** The steps, each with two bubbles to fill in. Answers stay in this browser. */
export function Guide({ parts }: { parts: Part[] }) {
  const [marks, setMarks] = useState<Marks>({});
  const [said, setSaid] = useState('');
  const steps = parts.flatMap((p) => p.steps);
  const tried = steps.filter((s) => marks[s.id]).length;

  useEffect(() => {
    try {
      setMarks(readMarks(localStorage.getItem(KEY)));
    } catch {
      // Private windows may refuse storage. The guide still works; it just won't be remembered.
    }
  }, []);
  const keep = (next: Marks) => {
    setMarks(next);
    setSaid('');
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // As above.
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(summaryOf(steps, marks));
      setSaid('Copied');
    } catch {
      setSaid('Your browser didn’t allow copying.');
    }
  };

  let number = 0;
  return (
    <>
      <div className={styles.progress}>
        <p role="status">
          <b>{tried}</b> of {steps.length} tried
        </p>
        <span aria-hidden="true">
          {steps.map((s) => (
            <i key={s.id} data-mark={marks[s.id]} />
          ))}
        </span>
      </div>
      {parts.map((part, p) => (
        <section key={part.name} className={styles.part} aria-labelledby={`part-${p}`}>
          <header>
            <h2 id={`part-${p}`}>{part.name}</h2>
            <p>About {part.minutes} minutes</p>
          </header>
          <ol start={number + 1}>
            {part.steps.map((s) => {
              number += 1;
              return (
                <li key={s.id} data-mark={marks[s.id]}>
                  <span className={styles.number} aria-hidden="true">
                    {number}
                  </span>
                  <div className={styles.step}>
                    <h3>{s.name}</h3>
                    <dl>
                      <div>
                        <dt>Do</dt>
                        <dd>
                          {s.do}{' '}
                          {s.go && (
                            <Link className={styles.go} href={s.go.href}>
                              {s.go.name}
                            </Link>
                          )}
                        </dd>
                      </div>
                      <div>
                        <dt>Expect</dt>
                        <dd>{s.expect}</dd>
                      </div>
                    </dl>
                  </div>
                  <fieldset>
                    <legend className="sr">Step {number}: did it match?</legend>
                    {(['yes', 'no'] as Mark[]).map((m) => (
                      <label key={m}>
                        <input type="radio" name={s.id} value={m} checked={marks[s.id] === m} onChange={() => keep({ ...marks, [s.id]: m })} />
                        <span>{m === 'yes' ? 'Matches' : 'Doesn’t'}</span>
                      </label>
                    ))}
                  </fieldset>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
      <div className={styles.done}>
        <button type="button" className="button" onClick={copy}>
          Copy my results
        </button>
        <button type="button" className={styles.clear} onClick={() => keep({})} disabled={tried === 0}>
          Start again
        </button>
        <span role="status">{said}</span>
      </div>
    </>
  );
}
