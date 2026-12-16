import { type BlueprintExtraction } from "@zoonk/ai/tasks/research/extract-exam-blueprint";
import { WORD_PATTERN, normalizeText } from "./passage-check";

type Task = NonNullable<BlueprintExtraction["mock"]>["sections"][number]["tasks"][number];
type Criterion = NonNullable<Task["grading"]>["criteria"][number];

export type CriterionPlace = { count: number; criterion: Criterion; index: number };

const LEVEL_LABEL_WORDS = 12;
const MIN_QUOTED_WORDS = 3;

/** A PDF's text layer prints a footnote mark as a plain number between a bracket and ";". */
const FOOTNOTE_MARK = /(?<=\))\d{1,2}(?=;)/gu;

const ELLIPSIS = /…|\.{3}/u;

/** Room for a label before a quoted row and its points after it. */
const ROW_MARGIN = 120;

function toWordLine(text: string): string {
  return ` ${normalizeText(text).match(WORD_PATTERN)?.join(" ") ?? ""} `;
}

/** A document's own text, with its footnote marks dropped when `marked` is false. */
function toDocumentLine({ marked, text }: { marked: boolean; text: string }): string {
  return toWordLine(marked ? text : normalizeText(text).replaceAll(FOOTNOTE_MARK, ""));
}

function toStretches({ marked, passage }: { marked: boolean; passage: string }): string[] {
  return passage
    .split(ELLIPSIS)
    .map((stretch) => toDocumentLine({ marked, text: stretch }))
    .filter((stretch) => stretch.trim());
}

type Stretch = { end: number; start: number };

/** Where each stretch sits in `line`, in the passage's order, or null when one is missing. */
function findInOrder({ line, stretches }: { line: string; stretches: string[] }): Stretch[] | null {
  const found: Stretch[] = [];
  let from = 0;

  for (const stretch of stretches) {
    const start = line.indexOf(stretch, from);

    if (start === -1) {
      return null;
    }

    found.push({ end: start + stretch.length, start });
    from = start + stretch.length - 1;
  }

  return found;
}

let lastLines: { lines: string[]; text: string } | null = null;

function documentLines(text: string): string[] {
  if (lastLines?.text !== text) {
    lastLines = { lines: [true, false].map((marked) => toDocumentLine({ marked, text })), text };
  }

  return lastLines.lines;
}

/**
 * The rule word for word in the document, in the row its passage quotes around "…": a stretch of the
 * passage runs over the rule's first word and one over its last. Only punctuation, spacing and
 * footnote marks may differ, so another row that opens the same way, such as another task's level,
 * doesn't count.
 */
export function isQuotedInRow({
  passage,
  quote,
  text,
}: {
  passage: string;
  quote: string;
  text: string;
}): boolean {
  const rule = toWordLine(quote);

  if (rule.split(" ").length - 2 < MIN_QUOTED_WORDS) {
    return false;
  }

  return documentLines(text).some((line, index) => {
    const stretches = toStretches({ marked: index === 0, passage });

    for (let at = line.indexOf(rule); at !== -1; at = line.indexOf(rule, at + 1)) {
      const from = Math.max(0, at - ROW_MARGIN);
      const end = at + rule.length;
      const found = findInOrder({ line: line.slice(from, end + ROW_MARGIN), stretches });

      const placed = found?.map((stretch) => ({
        end: stretch.end + from,
        start: stretch.start + from,
      }));

      if (
        placed?.some((stretch) => stretch.start <= at && stretch.end > at + 1) &&
        placed.some((stretch) => stretch.start < end - 1 && stretch.end >= end)
      ) {
        return true;
      }
    }

    return false;
  });
}

type QuotedRule = { passage: string; quoted: boolean; text: string };

/**
 * A long rule's passage can skip part of it with "…", and a checker rejects the words it skipped.
 * When code finds the rule word for word in the document, the checker only places it, so the claim
 * names it by its opening words, as many as one stretch of the passage quotes.
 */
function quotedOpening({ passage, quoted, text }: QuotedRule): string | null {
  const words = text.split(/\s+/u);
  const marks = [true, false];

  if (
    !quoted ||
    words.length <= LEVEL_LABEL_WORDS ||
    marks.some((marked) => toDocumentLine({ marked, text: passage }).includes(toWordLine(text)))
  ) {
    return null;
  }

  const stretches = marks.flatMap((marked) => toStretches({ marked, passage }));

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
