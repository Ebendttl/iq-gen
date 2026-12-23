import { around, KIND_NAMES, type AnswerRow, type QuestionAnswers } from '../replay/answers';
import styles from './pages.module.css';

function Said({ row }: { row: AnswerRow }) {
  const [before, quote, after] = around(row.text, row.quote);
  return (
    <blockquote className={styles.said}>
      {before}
      {quote && <mark>{quote}</mark>}
      {after}
    </blockquote>
  );
}

function Answer({ row, title }: { row: AnswerRow; title?: string }) {
  return (
    <article className={styles.answer} data-bluff={row.kind === 'bluffer' || undefined}>
      <header>
        <b className={styles.score}>
          {row.score}
          <span className={styles.outOf}> out of 10</span>
        </b>
        <span>
          {title ?? KIND_NAMES[row.kind]}
          <small>
            {row.kind === 'bluffer' ? 'Has done none of the job' : `Has done ${Math.round(row.ability * 100)}% of the job’s tasks`}, round {row.round}
          </small>
        </span>
      </header>
      <Said row={row} />
      <p className={styles.reason}>
        <b>Marker’s note:</b> {row.reason}
      </p>
    </article>
  );
}

/** Every answer in the run, so any mark can be checked. */
export function Answers({ questions }: { questions: QuestionAnswers[] }) {
  return (
    <section className={styles.answers} aria-labelledby="answers">
      <h2 id="answers">Every answer</h2>
      <p className={styles.lead}>The highlighted words are the ones each mark rests on. The marker saw none of the labels here.</p>
      <ol>
        {questions.map((q) => (
          <li key={q.id} id={q.id}>
            <h3>
              <span>{q.number}</span>
              {q.text}
            </h3>
            <p className={styles.fate}>
              {q.planted && 'Planted to fail. '}
              {q.out === null ? 'Kept to the end.' : `Out in round ${q.out}.`}
              {q.lost > 0 && ` ${q.lost} ${q.lost === 1 ? 'answer was' : 'answers were'} lost.`}
            </p>
            {q.pair && (
              <div className={styles.pair}>
                <Answer row={q.pair.strong} title="Best experienced answer" />
                <Answer row={q.pair.bluff} title="Best bluffer" />
              </div>
            )}
            {q.answers.length > 0 && (
              <details>
                <summary>
                  All {q.answers.length} marked answers<span className="unseen"> to question {q.number}</span>
                </summary>
                <div className={styles.pair}>
                  {q.answers.map((a) => (
                    <Answer key={a.id} row={a} />
                  ))}
                </div>
              </details>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
