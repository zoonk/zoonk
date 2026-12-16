import { type BlueprintExtraction } from "@zoonk/ai/tasks/research/extract-exam-blueprint";
import { WORD_PATTERN, normalizeText } from "./passage-check";

type Task = NonNullable<BlueprintExtraction["mock"]>["sections"][number]["tasks"][number];
type Criterion = NonNullable<Task["grading"]>["criteria"][number];

export type CriterionPlace = { count: number; criterion: Criterion; index: number };

const LEVEL_LABEL_WORDS = 12;
const MIN_QUOTED_WORDS = 3;

/** A PDF's text layer prints a footnote mark as a plain number after its bracket ("формулы)1;"). */
const FOOTNOTE_MARK = /(?<=\))\d{1,2}(?=[\s.,;:]|$)/gu;

const ELLIPSIS = /…|\.{3}/u;

let lastWords: { line: string; text: string } | null = null;

function toWordLine(text: string): string {
  const words = normalizeText(text).replaceAll(FOOTNOTE_MARK, "").match(WORD_PATTERN);
  return ` ${words?.join(" ") ?? ""} `;
}

/** Every word of `quote` in order with nothing between them: only punctuation and spacing differ. */
export function isWordForWord({ quote, text }: { quote: string; text: string }): boolean {
  if (lastWords?.text !== text) {
    lastWords = { line: toWordLine(text), text };
  }

  const words = toWordLine(quote);
  return words.split(" ").length - 2 >= MIN_QUOTED_WORDS && lastWords.line.includes(words);
}

type QuotedRule = { passage: string; quoted: boolean; text: string };

/**
 * A long rule's passage can skip part of it with "…", and a checker rejects the words it skipped.
 * When code finds the rule word for word in the document, the checker only places it, so the claim
 * names it by its opening words, as many as one stretch of the passage quotes.
 */
function quotedOpening({ passage, quoted, text }: QuotedRule): string | null {
  const words = text.split(/\s+/u);

  if (
    !quoted ||
    words.length <= LEVEL_LABEL_WORDS ||
    toWordLine(passage).includes(toWordLine(text))
  ) {
    return null;
  }

  const stretches = passage.split(ELLIPSIS).map((stretch) => toWordLine(stretch));

  for (let count = LEVEL_LABEL_WORDS; count >= MIN_QUOTED_WORDS; count -= 1) {
    const opening = words.slice(0, count).join(" ");

    if (stretches.some((stretch) => stretch.includes(toWordLine(opening)))) {
      return opening;
    }
  }

  return null;
}

export function describeLevel(rule: QuotedRule): string {
  const opening = quotedOpening(rule);
  return opening ? `the level that begins "${opening}"` : `the level "${rule.text}"`;
}

export function describeConvention(rule: QuotedRule): string {
  const opening = quotedOpening(rule);
  return opening ? `the grading rule that begins "${opening}" applies` : rule.text;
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
