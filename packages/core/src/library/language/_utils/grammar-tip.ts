import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import { normalizeDistractorKey } from "@zoonk/utils/distractors";
import { type GrammarTip } from "../../steps/contract/grammar-tip-schema";

type WrittenTip = NonNullable<LanguageLessonContent["tip"]>;
type Range = { end: number; start: number };

/** A tip is read on a phone in one glance: three steps at most, one crossed-out mistake. */
export const MAX_TIP_STEPS = 3;

const LETTER = /[\p{L}\p{M}\p{N}]/u;

/** A text and its translation that read the same, so the translation adds nothing. */
export function isSameText(text: string, other: string): boolean {
  return normalizeDistractorKey(text) === normalizeDistractorKey(other);
}

export function isLetterAt(text: string, index: number): boolean {
  const char = text[index];
  return char !== undefined && LETTER.test(char);
}

function occurrences(sentence: string, mark: string): number[] {
  const found: number[] = [];
  let start = sentence.indexOf(mark);

  while (start !== -1) {
    found.push(start);
    start = sentence.indexOf(mark, start + 1);
  }

  return found;
}

/**
 * Where a mark sits in its sentence: the first place it stands as its own word ("is" in "This is
 * it", never inside "This"), else its first place at all, which is right for an ending ("aba" in
 * "Esperaba") and for scripts written without spaces.
 */
function findMark({ mark, sentence }: { mark: string; sentence: string }): Range | null {
  const starts = occurrences(sentence, mark);

  const start =
    starts.find((at) => !isLetterAt(sentence, at - 1) && !isLetterAt(sentence, at + mark.length)) ??
    starts[0];

  return start === undefined ? null : { end: start + mark.length, start };
}

function mergeRanges(ranges: readonly Range[]): Range[] {
  const merged: Range[] = [];

  for (const range of ranges.toSorted((one, other) => one.start - other.start)) {
    const last = merged.at(-1);

    if (last && range.start <= last.end) {
      last.end = Math.max(last.end, range.end);
    } else {
      merged.push({ ...range });
    }
  }

  return merged;
}

export function toMarkedParts({
  marks,
  sentence,
}: {
  marks: readonly string[];
  sentence: string;
}): GrammarTip["steps"][number]["parts"] {
  const ranges = mergeRanges(marks.flatMap((mark) => findMark({ mark, sentence }) ?? []));
  let at = 0;

  const parts = ranges.flatMap(({ end, start }) => {
    const before = sentence.slice(at, start);
    at = end;

    return [
      ...(before ? [{ text: before }] : []),
      { mark: true as const, text: sentence.slice(start, end) },
    ];
  });

  const rest = sentence.slice(at);
  return [...parts, ...(rest ? [{ text: rest }] : [])];
}

export function tipStepSentence(step: GrammarTip["steps"][number]): string {
  return step.parts.map((part) => part.text).join("");
}

export function toStoredGrammarTip({
  language,
  tip,
}: {
  language: string;
  tip: WrittenTip;
}): GrammarTip {
  return {
    language,
    steps: tip.steps.map((step) => ({
      ...(step.mistake ? { mistake: step.mistake } : {}),
      parts: toMarkedParts({ marks: step.marks, sentence: step.sentence }),
      ...(step.romanization ? { romanization: step.romanization } : {}),
      text: step.text,
      ...(isSameText(step.sentence, step.translation) ? {} : { translation: step.translation }),
    })),
  };
}

/**
 * For readers that take an explanation's text alone (the lesson map, an older client). The
 * crossed-out mistake is a symbol, since a word here would be in one language for every learner.
 */
export function grammarTipText(tip: GrammarTip): string {
  return tip.steps
    .map((step, index) => {
      const sentence = `\`${tipStepSentence(step)}\``;
      const example = step.translation ? `${sentence}: ${step.translation}` : sentence;
      const wrong = step.mistake ? ` ✗ \`${step.mistake}\` ✓` : "";

      return `${index + 1}. ${step.text}${wrong} ${example}`;
    })
    .join("\n");
}
