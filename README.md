# IQ Gen

**Interview questions, marked like an exam.**

IQ Gen writes interview questions for a job, then tests them. Simulated candidates answer each one. Some have done the work and some only sound like it. A question that can't tell them apart gets struck out.

![The IQ Gen title card beside an exam answer sheet](docs/images/title.jpg)

> **The result: it didn't pass its own test.** The rule, written down in advance, was that planted weak questions must lose in all three jobs. They lost in one. "What are your greatest strengths?" reached the final in the other two. [All 390 answers and marks are published](https://iq-gen.vercel.app/method#results).

**See it live:** [iq-gen.vercel.app](https://iq-gen.vercel.app/)

**Watch it:** [the demo film](https://iq-gen.vercel.app/demo), 67 seconds, up to 4K

**Test it:** [the test guide](https://iq-gen.vercel.app/guide), about 11 minutes, with what to do and what to expect at each step

## The idea

Most question generators stop at writing questions. That leaves out the hard part: does the question work? "What are your greatest strengths?" sounds reasonable, but someone who has never done the job can answer it well.

So each run is a small experiment:

1. **Eight questions.** Six are written for the job. Two are planted: questions anyone could answer without having done it.
2. **Simulated candidates.** Each gets a record of which of the job's tasks they have done. Bluffers have heard of nearly all of them and done none.
3. **Blind marking.** The marker sees answers in shuffled order. It isn't told who has done the work, or that planted questions exist.
4. **A quote for every mark.** Code checks that the quoted words are really in the answer.
5. **Three rounds.** The questions that separate people least are dropped, and the rest meet new candidates. A run asks for 130 answers.

Each question's score is the chance that someone who has done the work outscores a bluffer: 0.50 is a coin toss and 1.00 is perfect. It always comes with a range.

![Eight questions plotted from bluffers to people who did it all, from a recorded run](docs/images/plot.jpg)

*Round 1 for a Site Reliability Engineer. Each line is one question. Useful ones climb from left to right.*

**The planted questions are the check on the method itself.** If one reaches the final round, the run is marked unreliable. So is a run that loses more than 5% of its answers. The rule was written down before the runs it applies to: see [docs/method-log.md](docs/method-log.md).

## Results

Recorded on 24 December 2026 with `gemini-helium` and `gemini-3.5-flash-lite`. The score is the chance that someone who has done the work outscores a bluffer, with its 95% range.

| Job | "What are your greatest strengths?" (planted) | "Why do you want to work here?" (planted) | Best question written | Verdict |
|---|---|---|---|---|
| Site Reliability Engineer | 0.22 [0.00, 0.59], out in round 1 | 0.38 [0.13, 0.69], out in round 1 | 0.95 [0.77, 1.00] | Pass |
| Paediatric Nurse | **0.86 [0.64, 1.00], reached the final** | 0.13 [0.00, 0.47], out in round 1 | 1.00 [0.84, 1.00] | Fail |
| Customer Success Manager | **0.85 [0.64, 0.98], reached the final** | 0.75 [0.41, 1.00], out in round 1 | 0.90 [0.69, 1.00] | Fail |

**Why:** simulated candidates who had done the work backed up their strengths with real incidents, and bluffers listed duties. The question may be better than its reputation, or the simulated candidates may be too ready to tell stories. These runs can't say which.

**Why it stops there:** changing the method until that question lost would be tuning the test to give a chosen answer. The confirmation jobs were never run, because the rule wasn't met. [docs/method-log.md](docs/method-log.md) has every decision, in order.

**Cost:** 48 to 52 model calls and up to $0.13 a run at list prices. Testing took ten minutes with all three side by side on the free tier.

## How it's built

```mermaid
flowchart LR
  engine[Engine] -->|appends| log[(Event log)]
  engine <-->|schema-checked calls| gemini[Gemini]
  log --> reducer[One pure reducer]
  reducer --> replay[Replay]
  reducer --> page[Run page]
  reducer --> stats[Report]
```

- **An append-only event log and one reducer.** The replay, the run pages and the command-line report all rebuild their state from the same events, so they can't disagree.
- **Runs resume without paying twice.** Each model call has a key. A finished call is read from the log and never made again, and running out of quota pauses a run.
- **The statistics are plain, tested TypeScript**: outscore probability, bootstrap ranges and comparisons between questions. See [src/engine/stats.ts](src/engine/stats.ts).
- **Model names live in one file**: [src/engine/config.ts](src/engine/config.ts).
- **Results are read from the logs, not typed.** `/method` computes its figures, and tests fail if the words around them stop being true.

The site is Next.js, React and strict TypeScript, with three.js loaded only when it's needed.

| Folder | What's in it |
|---|---|
| `src/engine` | The experiment: prompts, schemas, event log, reducer, statistics |
| `src/replay` | Turns a finished run into a timeline, a plot and a list of answers |
| `src/ui`, `app` | The pages, laid out for phones first |
| `src/film`, `scripts/film*.ts` | The demo film, drawn frame by frame from the app itself |
| `src/server` | A rule for where live features could run on a free key. Not used by the site |
| `tests` | Unit tests. They use recorded or fake model responses and need no key |

## Run it

You need Node.js 22 or newer.

```bash
npm ci
npm run dev        # http://localhost:3000, no key needed
npm test
npm run typecheck
```

To run the experiment, copy `.env.example` to `.env`, add a Gemini key, then:

```bash
npm run engine -- --role "Customer Success Manager"
```

Logs go to `runs/`, which Git ignores. Add `--resume runs/<file>.jsonl` to continue one. A full run makes about 48 model calls, so on the free tier it is slow and may stop at the daily limit.

## Known limits

- The candidates are simulated. Real people may answer differently.
- The answers and marks come from language models, which may share the same blind spots.
- This is not validated hiring science. IQ Gen never scores real job applicants.
- The site replays recorded runs. New ones are made from the command line.
- Each job was run once, so rankings could change on a second run.
- A finalist's score includes the rounds that chose it, which flatters it a little.
- On Gemini's free tier, Google may use what is sent to improve its products. Don't put private information in a run.

## Licence

[MIT](LICENSE)
