import { type OfficialItem } from "@zoonk/ai/tasks/_utils/lesson-curriculum";

const WORD = /[\p{L}\p{M}\p{N}]+/gu;

/**
 * Long enough that two people writing about the same thing don't reach it by chance, names of laws
 * and offices included, and short enough to catch one sentence lifted from a page.
 */
const COPIED_WORDS = 12;

type Word = { end: number; start: number; word: string };

function toWords(text: string): Word[] {
  return [...text.matchAll(WORD)].map((match) => ({
    end: match.index + match[0].length,
    start: match.index,
    word: match[0].toLowerCase(),
  }));
}

function toRun(words: readonly Word[], index: number): string {
  return words
    .slice(index, index + COPIED_WORDS)
    .map(({ word }) => word)
    .join(" ");
}

/** The passages of `text` that repeat a source's words, one after another, whole. */
export function findCopiedRuns({ sources, text }: { sources: string; text: string }): string[] {
  const words = toWords(text);
  const lastStart = words.length - COPIED_WORDS;

  if (lastStart < 0) {
    return [];
  }

  const sourceWords = toWords(sources);
  const known = new Set(sourceWords.map((_, index) => toRun(sourceWords, index)));

  const starts = Array.from({ length: lastStart + 1 }, (_, index) => index).filter((index) =>
    known.has(toRun(words, index)),
  );

  // Runs that overlap are one passage.
  const passages = starts.reduce<{ from: number; to: number }[]>((found, start) => {
    const last = found.at(-1);
    const to = start + COPIED_WORDS - 1;

    if (last && start <= last.to) {
      last.to = to;
      return found;
    }

    found.push({ from: start, to });
    return found;
  }, []);

  return passages.map(({ from, to }) => text.slice(words[from]?.start, words[to]?.end));
}

/** Everything a school's text must say in its own words: the curriculum it answers, and what it was written from. */
export function listOfficialTexts(
  items: readonly OfficialItem[],
  sources: string | null | undefined,
): string {
  return [
    sources,
    ...items.flatMap(({ examples, explanation, text }) => [text, explanation, examples]),
  ]
    .filter(Boolean)
    .join("\n");
}
