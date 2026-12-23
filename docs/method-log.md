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
