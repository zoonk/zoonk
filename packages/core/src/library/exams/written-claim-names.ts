import { type BlueprintExtraction } from "@zoonk/ai/tasks/research/extract-exam-blueprint";
import { WORD_PATTERN, normalizeText } from "./passage-check";

type Task = NonNullable<BlueprintExtraction["mock"]>["sections"][number]["tasks"][number];
type Criterion = NonNullable<Task["grading"]>["criteria"][number];

export type CriterionPlace = { count: number; criterion: Criterion; index: number };

const LEVEL_LABEL_WORDS = 12;
const MIN_QUOTED_WORDS = 3;

/** A PDF's text layer prints a footnote mark as a plain number between a bracket and ";". */
const FOOTNOTE_MARK = /(?<=\))\d{1,2}(?=;)/gu;

/** A reading may write the list labels ("I)", "IV)") a PDF's text layer leaves out. */
const LIST_LABEL = /(?<=^|[\s:;.])[ivx]{1,4}\)/giu;

const ELLIPSIS = /…|\.{3}/u;

/** Room for a label before a quoted row and its points after it. */
const ROW_MARGIN = 120;

function toWordLine(text: string): string {
  return ` ${normalizeText(text.replaceAll(LIST_LABEL, " ")).match(WORD_PATTERN)?.join(" ") ?? ""} `;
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

function hasInOrder({ line, stretches }: { line: string; stretches: string[] }): boolean {
  let from = 0;

  return stretches.every((stretch) => {
    const at = line.indexOf(stretch, from);
    from = at + stretch.length - 1;
    return at !== -1;
  });
}

/** Where `stretch` occurs in `line` over the character at `position`, or -1. */
function findCovering({
  line,
  position,
  stretch,
}: {
  line: string;
  position: number;
  stretch: string;
}): number {
  const at = line.indexOf(stretch, Math.max(0, position - stretch.length + 1));
  return at !== -1 && at <= position ? at : -1;
}

/**
 * The passage in order from the rule's start, its stretches in the row running over the rule's first
 * word and its last. Stretches that open the passage before the rule, such as its criterion's name,
 * count only when the rule's own first stretch doesn't occur between them and the rule, so another
 * task's heading above it doesn't.
 */
function quotesRow({
  ends,
  from,
  line,
  stretches,
  to,
}: {
  ends: number[];
  from: number;
  line: string;
  stretches: string[];
  to: number;
}): boolean {
  const row = line.slice(from, to);

  return stretches.some((_, split) => {
    const [before, inRow] = [stretches.slice(0, split), stretches.slice(split)];
    const [last, first] = [before.at(-1), inRow[0] ?? ""];
    const start = findCovering({ line: row, position: ends[0] ?? 0, stretch: first });

    if (
      start === -1 ||
      !hasInOrder({ line: row.slice(start), stretches: inRow }) ||
      !ends.every((position) => coversPosition({ line: row, position, stretches: inRow }))
    ) {
      return false;
    }

    if (!last) {
      return true;
    }

    const opening = from + start;
    const at = line.lastIndexOf(last, opening - last.length + 1);

    return (
      at !== -1 &&
      hasInOrder({ line: line.slice(0, at + last.length), stretches: before }) &&
      !line.slice(at + last.length - 1, opening).includes(first)
    );
  });
}

/** Whether some stretch sits in `line` over the character at `position`. */
function coversPosition({
  line,
  position,
  stretches,
}: {
  line: string;
  position: number;
  stretches: string[];
}): boolean {
  return stretches.some((stretch) => findCovering({ line, position, stretch }) !== -1);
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
 * passage runs over the rule's first word, and one over its last or right after it, such as the row's
 * points. Only punctuation, spacing and footnote marks may differ, so another row that opens the same
 * way, such as another task's level, doesn't count.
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
      const to = at + rule.length + ROW_MARGIN;
      const ends = [at + 1, at + rule.length - 1].map((position) => position - from);

      if (quotesRow({ ends, from, line, stretches, to })) {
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
    const endsOnLabel = toWordLine(words[count - 1] ?? "").trim() === "";

    if (!endsOnLabel && stretches.some((stretch) => stretch.includes(toWordLine(opening)))) {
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
