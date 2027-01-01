/** Longer than this, a line with no full stop is still a paragraph. */
const MAX_ITEM = 140;

const SENTENCE_END = /[.!?。！？…:][\s"'”’)]*$/u;

function isShort(line: string): boolean {
  return line.length <= MAX_ITEM && !SENTENCE_END.test(line);
}

/**
 * Which lines were a list in the posting: two or more in a row that end like no sentence does, such
 * as a team's tools. The saved words don't say it, since a page's marks aren't words.
 */
export function listItems(lines: readonly string[]): boolean[] {
  return lines.map((line, index) => {
    const around = [lines[index - 1], lines[index + 1]];
    return isShort(line) && around.some((other) => other !== undefined && isShort(other));
  });
}
