# Method log

Decisions about the experiment, written down before the runs they apply to.
Newest last. Entries are not edited after the fact; corrections are new entries.

## 2026-12-23, entry 1: what the first runs showed

Free-tier key, substitute models (gemini-helium and gemini-3.5-flash-lite).

- Runs in `partial-answers` are void. A prompt change led most round 1 candidates to answer
  one question of eight, and the schema let that through. Questions were also
  ranked on as few as two marks.
- In those runs a control reached the final in all three roles. "What are your
  greatest strengths?" scored 0.96 for Site Reliability Engineer on 18 marks,
  which missing data does not explain.
- Reading the answers did explain it. Capable candidates told their best incident
  stories although the question asks for none, and the grader credited any
  evidence of job skill whether or not the question asked for it. The experiment
  was measuring the candidate, not the question.

## 2026-12-23, entry 2: fixed before the next run

### What makes a question a control

A control is a question that someone with no experience of the job can answer
completely and honestly. All three must hold, judged from the wording alone:

1. It names no task, situation, decision, tool or person from the work.
2. It could be asked unchanged for any job.
3. A complete answer needs only facts about oneself: traits, wishes, plans or taste.

This is a claim about what the wording asks for. It is not a promise that the
question will fail. If a control separates people, that is a result and is reported.

### What changes, for every candidate and every question alike

- Candidates note what each question asks for, then answer that. They bring in
  their record only where the question calls for it.
- A separate step reads all eight questions, unlabelled and in shuffled order,
  before anyone answers, and states what each asks for from its wording alone.
- The grader credits only evidence that responds to what was asked.

Neither the candidates, the question reader nor the grader is told that controls
exist. A test checks their prompts for it.

### Development and confirmation are kept apart

- Development: Site Reliability Engineer, Paediatric Nurse, Customer Success
  Manager, with "What are your greatest strengths?" and "Why do you want to work
  here?". These have been looked at, so good results on them prove little.
- Confirmation: Structural Engineer with "What is your greatest weakness?" and
  "Where do you see yourself in five years?"; Restaurant Head Chef with "How would
  your friends describe you?" and "What motivates you?". Not run before this entry.
- Kept back for the planned models: "Why should we hire you?" and "If you were an
  animal, which would you be and why?".

### Pass rule

The method moves to confirmation if, in all three development roles, no control
reaches the final and under 5% of answers are lost. Confirmation is run once and
reported whatever it shows. If it fails and the method changes, those roles and
controls count as development from then on, and new ones are needed.

## 2026-12-23, entry 3: second development run, incomplete

The key reached its daily limit (500 requests to gemini-3.5-flash-lite) partway
through. The engine recorded the missing answers as lost instead of pausing, so
no run met the pass rule: 14%, 21% and 100% of answers were lost.

Round 1 was complete for two roles, with 10 marks a question:

| Role | "Greatest strengths" | "Why do you want to work here?" |
|---|---|---|
| Customer Success Manager | 0.69 [0.25, 1.00], out in round 1 | 0.03 [0.00, 0.36], out in round 1 |
| Paediatric Nurse | 0.59 [0.13, 1.00], out in round 1 | 0.00 [0.00, 0.32], out in round 1 |

Two things count against the method as it stood:

- Bluffers were not fluent. They averaged about 40 words against 56 to 73 for
  capable candidates, and gave general advice when asked for a past event. That
  makes every "tell me about a time" question look better than it is.
- Marks tracked answer length in the nurse run (rank correlation 0.76).

One generated question ranked bluffers above capable candidates (0.03): "What is
the exact sequence of steps you take when a key user stops logging in...". It
asks for a procedure, which is what a well-read outsider has. That is the kind of
question the experiment exists to reject.

## 2026-12-23, entry 4: fixed before the third development run

- Every candidate, of every kind, is asked for 50 to 110 words.
- A bluffer asked for an event makes one up, told as if it happened, using only
  what they have heard. This should lower the scores of good questions.
- Running out of quota pauses a run. It no longer counts as lost answers.
- A run that loses more than 5% of its answers is marked unreliable, like one
  where a control reaches the final.

The control definition, the split between development and confirmation, and the
pass rule are unchanged. All three development roles are run again from round 1.

## 2026-12-24, entry 5: third development run, complete, and the method fails

All three roles ran to the end from round 1 with the changes in entry 4. The
questions and records written on 2026-12-23 were reused; every candidate, answer
and mark is new. 390 of 390 answers were marked.

| Role | "Greatest strengths" | "Why do you want to work here?" | Verdict |
|---|---|---|---|
| Site Reliability Engineer | 0.22 [0.00, 0.59], out in round 1 | 0.38 [0.13, 0.69], out in round 1 | pass |
| Paediatric Nurse | 0.86 [0.64, 1.00], reached the final | 0.13 [0.00, 0.47], out in round 1 | fail |
| Customer Success Manager | 0.85 [0.64, 0.98], reached the final | 0.75 [0.41, 1.00], out in round 1 | fail |

The pass rule needed all three roles. It held in one.

The question separated people in every round of both failed runs, so it was not
one lucky round. Reading all 48 answers to it: nearly every capable candidate
illustrated a strength with an incident from their record, and bluffers listed
duties of the job. The marker was told to count only what answers the question,
and an example of a strength does answer it.

Bluffers were more fluent than before (72 to 75 words on average against 74 to 85
for capable candidates), and marks tracked length less (rank correlation 0.21 to
0.37, against 0.76 in the earlier nurse run).

## 2026-12-25, entry 6: the experiment ends here

- The method is not changed again. It has been changed after both earlier runs,
  and this result has no fault in the data to explain it away. Another change made
  because this control won would be tuning against the control.
- Entry 2 said that if a control separates people, that is a result and is
  reported. It is reported on `/method`, with all three runs in full.
- The confirmation roles were not run, because the pass rule was not met. Their
  controls remain unused.
- What would move this forward is people: the same questions put to real
  candidates, and marks checked against human raters. Neither has been done.
