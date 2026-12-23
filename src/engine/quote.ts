const normalise = (text: string): string =>
  text
    .normalize('NFKC')
    .replace(/[\u2018\u2019\u201B]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2010-\u2015]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

const stripEnds = (text: string): string => text.replace(/^["'\s.\u2026]+|["'\s.,;:\u2026]+$/g, '');

/** True if the grader's quote really appears in the answer. Typography and case
 *  may differ; words may not. Very short quotes prove nothing, so need 3 words
 *  unless the whole answer is shorter than that. */
export function quoteAppears(quote: string, answer: string): boolean {
  const q = stripEnds(normalise(quote));
  const a = normalise(answer);
  if (q === '') return false;
  const words = (s: string) => s.split(' ').length;
  if (words(q) < Math.min(3, words(stripEnds(a)))) return false;
  return a.includes(q);
}
