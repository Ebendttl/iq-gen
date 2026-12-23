/**
 * The film's running order, in seconds. The renderer, the music and the
 * chapters on /demo all read it, so they cannot drift apart.
 */
export const BEAT = 0.6;
export const BAR = BEAT * 4;
export const FPS = 60;

export interface Shot {
  id: 'hook' | 'title' | 'job' | 'questions' | 'scan' | 'marking' | 'walls' | 'inks' | 'phones' | 'end';
  from: number;
  /** Chapter name on /demo. Shots without one belong to the chapter before. */
  chapter?: string;
}

const bars = (n: number) => +(n * BAR).toFixed(3);

export const SHOTS: readonly Shot[] = [
  { id: 'hook', from: bars(0), chapter: 'The problem' },
  { id: 'title', from: bars(2.5) },
  { id: 'job', from: bars(4), chapter: 'Start with a job title' },
  { id: 'questions', from: bars(7), chapter: 'Eight questions, two planted' },
  { id: 'scan', from: bars(9), chapter: 'Marked blind' },
  { id: 'marking', from: bars(12), chapter: 'Good questions climb' },
  { id: 'walls', from: bars(17), chapter: 'Look at one question' },
  { id: 'inks', from: bars(20), chapter: 'Make it yours' },
  { id: 'phones', from: bars(22) },
  { id: 'end', from: bars(24.5), chapter: 'What’s left standing' },
];
export const LENGTH = bars(28);

export const endOf = (i: number): number => SHOTS[i + 1]?.from ?? LENGTH;
export const startOf = (id: Shot['id']): number => SHOTS.find((s) => s.id === id)!.from;

export interface Chapter {
  name: string;
  from: number;
  to: number;
}
/** Shots grouped under the names a viewer sees. */
export const CHAPTERS: readonly Chapter[] = SHOTS.filter((s) => s.chapter).map((s, i, named) => ({ name: s.chapter!, from: s.from, to: named[i + 1]?.from ?? LENGTH }));
export const chapterAt = (seconds: number): number => CHAPTERS.findLastIndex((c) => seconds >= c.from - 0.05);
/** 67.2 reads 1:07. */
export const clock = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
