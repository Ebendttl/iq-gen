/** The name in filled bubbles, seven rows high, the way a form spells everything else. */
const GLYPHS: Record<string, readonly string[]> = {
  I: ['###', '.#.', '.#.', '.#.', '.#.', '.#.', '###'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  G: ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.###.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  N: ['#...#', '##..#', '#.#.#', '#.#.#', '#..##', '#...#', '#...#'],
};
const ROWS = 7;

/** Lines of words, centred, with one empty bubble all round and one between letters. */
export function bubbleSheet(lines: readonly string[]): { columns: number; rows: number; marks: [column: number, row: number][] } {
  const set = lines.map((line) =>
    Array.from({ length: ROWS }, (_, r) => [...line].map((ch) => (ch === ' ' ? '.' : (GLYPHS[ch]?.[r] ?? ''))).join('.')),
  );
  const columns = Math.max(...set.map((rows) => rows[0]!.length)) + 2;
  const marks: [number, number][] = [];
  set.forEach((rows, l) => {
    const indent = Math.floor((columns - rows[0]!.length) / 2);
    rows.forEach((row, r) => {
      [...row].forEach((c, x) => c === '#' && marks.push([indent + x, 1 + l * (ROWS + 1) + r]));
    });
  });
  return { columns, rows: lines.length * (ROWS + 1) + 1, marks };
}
