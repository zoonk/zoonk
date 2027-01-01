import { isFenceEnd, readFenceStart } from "./_utils/fence-lines";

/** From one heading to the next. The first has whatever comes before any. */
export type PagePart = {
  /** Its heading, numbered from the second time the page says it: "Example", then "Example (2)". */
  name: string;
  text: string;
  title: string;
};

const HEADING = /^(?<marks>#{2,3})\s+(?<words>.+)$/u;
const LEAST_PARTS = 2;

function listHeadings(lines: readonly string[]): { depth: number; line: number; words: string }[] {
  const found: { depth: number; line: number; words: string }[] = [];
  let fence: string | null = null;

  for (const [line, text] of lines.entries()) {
    if (fence) {
      fence = isFenceEnd(text, fence) ? null : fence;
    } else {
      fence = readFenceStart(text)?.fence ?? null;
      const { marks, words } = HEADING.exec(text)?.groups ?? {};

      if (marks && words) {
        found.push({ depth: marks.length, line, words: words.trim() });
      }
    }
  }

  return found;
}

/** A page at its main headings, which is where it can become two lessons. */
export function splitAtHeadings(text: string): PagePart[] {
  const lines = text.split(/\r?\n/u);
  const headings = listHeadings(lines);
  const main = headings.filter(({ depth }) => depth === 2);
  const chosen = main.length >= LEAST_PARTS ? main : headings;
  const starts = [{ line: 0, words: "" }, ...chosen];
  const times = new Map<string, number>();

  return starts.flatMap(({ line, words }, index) => {
    const time = (times.get(words) ?? 0) + 1;
    times.set(words, time);

    const part = lines
      .slice(line, starts[index + 1]?.line)
      .join("\n")
      .trim();

    return part
      ? [{ name: time > 1 ? `${words} (${time})` : words, text: part, title: words }]
      : [];
  });
}

/**
 * The parts of a page a lesson was given, by their names, read from the page as it is now. All of it
 * when the page has other headings since, or the lesson has the whole page.
 */
export function takeParts(text: string, names: readonly string[]): string {
  const [first] = names;
  const last = names.at(-1);
  const parts = splitAtHeadings(text);
  const from = parts.findIndex(({ name }) => name === first);
  const to = parts.findIndex(({ name }) => name === last);

  return first === undefined || from === -1 || to < from
    ? text
    : parts
        .slice(from, to + 1)
        .map((part) => part.text)
        .join("\n\n");
}
