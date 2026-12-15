import { type BlueprintExtraction } from "@zoonk/ai/tasks/research/extract-exam-blueprint";
import { WORD_PATTERN, normalizeText } from "./passage-check";

type Task = NonNullable<BlueprintExtraction["mock"]>["sections"][number]["tasks"][number];
type Criterion = NonNullable<Task["grading"]>["criteria"][number];

export type CriterionPlace = { count: number; criterion: Criterion; index: number };

const LEVEL_LABEL_WORDS = 12;
const MIN_QUOTED_WORDS = 3;

let lastWords: { line: string; text: string } | null = null;

function toWordLine(text: string): string {
  return ` ${normalizeText(text).match(WORD_PATTERN)?.join(" ") ?? ""} `;
}

/** Every word of `quote` in order with nothing between them: only punctuation and spacing differ. */
export function isWordForWord({ quote, text }: { quote: string; text: string }): boolean {
  if (lastWords?.text !== text) {
    lastWords = { line: toWordLine(text), text };
  }

  const words = toWordLine(quote);
  return words.split(" ").length - 2 >= MIN_QUOTED_WORDS && lastWords.line.includes(words);
}

/**
 * A long descriptor's passage skips part of it with "…", and a checker rejects the words it skipped.
 * When code finds the descriptor word for word in the document, the checker only places the level and
 * its points, so its opening words name it.
 */
export function describeLevel({ quoted, text }: { quoted: boolean; text: string }): string {
  const words = text.split(/\s+/u);

  return quoted && words.length > LEVEL_LABEL_WORDS
    ? `the level that begins "${words.slice(0, LEVEL_LABEL_WORDS).join(" ")}"`
    : `the level "${text}"`;
}

/**
 * A reading names a criterion its documents may only number ("Критерий 1 … 1") or not name at all
 * ("Максимальный балл | 2"). A name its passage doesn't state is the reading's label, so the claim on
 * its points names the criterion by its place instead.
 */
export function nameCriterion({ count, criterion, index }: CriterionPlace): string {
  if (count === 1) {
    return "the answer";
  }

  return normalizeText(criterion.passage).includes(normalizeText(criterion.text))
    ? `"${criterion.text}"`
    : `criterion ${index + 1} of ${count}`;
}
