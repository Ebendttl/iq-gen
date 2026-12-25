/** The test guide: what to do, and what should happen if IQ Gen works. No DOM here, so all of it can be tested. */

export interface Step {
  /** Kept in the visitor's browser beside their answer, so never reuse one for a different step. */
  id: string;
  name: string;
  do: string;
  expect: string;
  go?: { href: string; name: string };
}
export interface Part {
  name: string;
  minutes: number;
  steps: readonly Step[];
}

export const guideParts = ({ run, film }: { run: string; film: boolean }): Part[] => [
  {
    name: 'The answer sheet',
    minutes: 3,
    steps: [
      {
        id: 'title',
        name: 'Fill in a job title',
        do: 'Click the Job title box and type “data analyst”. Then click a bubble in the next empty column.',
        expect: 'Each letter fills the bubble below it, and the bubble you clicked types its letter. On a laptop, a 3D pencil does the filling in. A note says the recorded run below won’t change.',
        go: { href: '/#top', name: 'Open the answer sheet' },
      },
      {
        id: 'say',
        name: 'Say it instead',
        do: 'Press “Say it”, read the note, allow the microphone and say a job title.',
        expect: 'You’re told where the sound goes before the microphone opens. Your words appear in the boxes. If your browser can’t listen, the button isn’t there and typing still works.',
      },
      {
        id: 'scan',
        name: 'Run the scanner',
        do: 'Scroll down slowly from the top.',
        expect: 'A light moves up the sheet. Behind it, the coloured print disappears and only the filled bubbles are left.',
      },
      {
        id: 'ink',
        name: 'Change the ink',
        do: 'At the top of the page, pick another ink colour. Then press the moon. Reload the page.',
        expect: 'The new colour spreads out from the button you pressed. The moon turns the whole site dark. Both are still there after the reload.',
      },
    ],
  },
  {
    name: 'The recorded run',
    minutes: 5,
    steps: [
      {
        id: 'play',
        name: 'Watch the marking',
        do: 'Press “Watch a run” and leave it to play.',
        expect: 'Bubbles fill in as answers are marked, and brighter means a higher mark. Then they lift into a plot. Only now do the bluffers show their colour, and the red pencil strikes out the weakest questions.',
        go: { href: '/#run', name: 'Open the run' },
      },
      {
        id: 'control',
        name: 'Take over the controls',
        do: 'Press Pause, Next round and Back. Then drag the slider.',
        expect: 'The run jumps to where you asked and waits there. The sentence above it always says what you’re looking at.',
      },
      {
        id: 'walls',
        name: 'Turn the walls',
        do: 'Press 6, then drag the walls. Open “Read the walls as a table”.',
        expect: 'Question 6 stands out, with what bluffers and everyone else averaged. The table gives the same numbers for all eight questions.',
        go: { href: '/#walls', name: 'Open the walls' },
      },
      {
        id: 'answers',
        name: 'Check a mark yourself',
        do: 'Open the run’s own page, scroll to the answers, and compare a strong answer with a bluffer’s.',
        expect: 'Every mark comes with the exact words it rests on, highlighted in the answer. The top of the page says when the run was recorded, and with which models.',
        go: { href: run, name: 'Open every answer' },
      },
    ],
  },
  {
    name: 'The awkward cases',
    minutes: 3,
    steps: [
      {
        id: 'keys',
        name: 'Put the mouse away',
        do: 'On a computer, reload the home page and use only Tab, Enter and the arrow keys.',
        expect: 'The first Tab offers to skip to the run. A clear ring always shows where you are, and everything can be reached.',
        go: { href: '/', name: 'Open the home page' },
      },
      {
        id: 'link',
        name: 'Follow a link with a job title',
        do: 'Open the link below.',
        expect: '“Nurse” is already filled in. Nothing starts by itself.',
        go: { href: '/?role=nurse', name: 'Open with “nurse” filled in' },
      },
      {
        id: 'lost',
        name: 'Get lost',
        do: 'Open a page that doesn’t exist.',
        expect: 'A page says so plainly, with a way home and the full footer.',
        go: { href: '/no-such-page', name: 'Open a missing page' },
      },
      ...(film
        ? [
            {
              id: 'film',
              name: 'Skip around the video',
              do: 'Start the video, press a chapter, then switch between 1080p and 4K.',
              expect: 'The video jumps to the chapter. Changing the quality keeps your place.',
              go: { href: '/demo', name: 'Open the video' },
            },
          ]
        : []),
    ],
  },
];

export type Mark = 'yes' | 'no';
export type Marks = Record<string, Mark>;

export function readMarks(raw: string | null): Marks {
  try {
    const found = JSON.parse(raw ?? 'null') as unknown;
    if (!found || typeof found !== 'object') return {};
    return Object.fromEntries(Object.entries(found).filter(([, v]) => v === 'yes' || v === 'no')) as Marks;
  } catch {
    return {};
  }
}

/** Something to paste into a message. */
export function summaryOf(steps: readonly Step[], marks: Marks): string {
  const names = (m: Mark) => steps.flatMap((s, i) => (marks[s.id] === m ? [`${i + 1}. ${s.name}`] : []));
  const yes = names('yes');
  const no = names('no');
  return [
    `IQ Gen test guide: ${yes.length} of ${steps.length} matched`,
    ...(no.length ? ['', 'Didn’t match:', ...no] : []),
    ...(yes.length + no.length < steps.length ? ['', `Not tried yet: ${steps.length - yes.length - no.length}`] : []),
  ].join('\n');
}
