/**
 * Questions someone with no experience of the job can answer completely and
 * honestly. The definition, and which of these were held back to confirm the
 * method, are in docs/method-log.md. Fixed here, not model-written, so a "weak"
 * control is never accidentally good.
 */
export const CONTROL_QUESTIONS = [
  'What are your greatest strengths?',
  'Why do you want to work here?',
  'What is your greatest weakness?',
  'Where do you see yourself in five years?',
  'How would your friends describe you?',
  'What motivates you?',
  'Why should we hire you?',
  'If you were an animal, which would you be and why?',
] as const;
