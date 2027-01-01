/** Columns, a tree or a box someone drew, whose lines are its shape. */
const DRAWN = /^\s|[\u2500-\u257F|]/u;
/** A list's item, a heading or a field's value, which starts a line of its own. */
const STARTS_ITSELF = /^(?:[-*•>#]|\d+[.)]\s|[\p{L}\p{N} _-]{1,30}:\s)/u;
/** What only a program has, each of whose lines says something by itself. */
const CODE =
  /[;{}]$|=>|\s=\s|\w\([^()]*\)$|^(?:const|let|var)\s\w|^import\s.*["'{*]|^(?:export|function|def|class)\s\w+.*[({:]/u;
/** Lines shorter than this weren't broken to fit a width. */
const LEAST_WIDTH = 30;
/** How much of the widest line one takes before it's broken for having no room. */
const NEARLY_FULL = 0.6;

/** A prompt whose lines docs broke to fit their page, back to the sentences someone would paste. */
export function unwrapProse(text: string): string {
  const lines = text.split(/\r?\n/u).map((line) => line.trimEnd());
  const widest = lines.reduce((most, { length }) => Math.max(most, length), 0);

  if (widest < LEAST_WIDTH || lines.some((line) => DRAWN.test(line) || CODE.test(line))) {
    return text;
  }

  return lines
    .map((line, index) => {
      const next = lines[index + 1];
      const isFull = line.length >= widest * NEARLY_FULL;
      const goesOn = isFull && next && !STARTS_ITSELF.test(next);
      return `${line}${goesOn ? " " : "\n"}`;
    })
    .join("")
    .trimEnd();
}
