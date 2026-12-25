import { type AnswerDiffPart } from "../_components/answer-diff-parts";

const UNSPACED =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;

function isUnspaced(text: string): boolean {
  return UNSPACED.test(text) && !/\s/u.test(text);
}

const GRAPHEMES = new Intl.Segmenter(undefined, { granularity: "grapheme" });

function toGraphemes(text: string): string[] {
  return Array.from(GRAPHEMES.segment(text), ({ segment }) => segment);
}

function sharedLength(first: readonly string[], second: readonly string[]): number {
  const end = first.findIndex((character, index) => character !== second[index]);
  return end === -1 ? first.length : end;
}

function narrow(wrong: string, right: string): AnswerDiffPart[] {
  const from = toGraphemes(wrong);
  const to = toGraphemes(right);
  const lead = sharedLength(from, to);
  const trail = sharedLength(from.slice(lead).toReversed(), to.slice(lead).toReversed());

  return [
    { kind: "same", text: from.slice(0, lead).join("") },
    { kind: "wrong", text: from.slice(lead, from.length - trail).join("") },
    { kind: "right", text: to.slice(lead, to.length - trail).join("") },
    { kind: "same", text: from.slice(from.length - trail).join("") },
  ];
}

function pairs(wrong?: AnswerDiffPart, right?: AnswerDiffPart): boolean {
  return (
    wrong?.kind === "wrong" &&
    right?.kind === "right" &&
    isUnspaced(wrong.text) &&
    isUnspaced(right.text)
  );
}

export function joinUnchanged(parts: readonly AnswerDiffPart[]): AnswerDiffPart[] {
  const merged: AnswerDiffPart[] = [];

  for (const part of parts.filter((each) => each.text)) {
    const last = merged.at(-1);

    if (last?.kind === "same" && part.kind === "same") {
      merged[merged.length - 1] = { kind: "same", text: `${last.text}${part.text}` };
    } else {
      merged.push(part);
    }
  }

  return merged;
}

/**
 * A script written without spaces keeps a whole sentence in one word, so a change there narrows to
 * the characters that differ: 私は犬が好きです → 猫 strikes only 犬.
 */
export function narrowUnspaced(parts: readonly AnswerDiffPart[]): AnswerDiffPart[] {
  const narrowed = parts.flatMap((part, index): AnswerDiffPart[] => {
    const next = parts[index + 1];

    if (next && pairs(part, next)) {
      return narrow(part.text, next.text);
    }

    return pairs(parts[index - 1], part) ? [] : [part];
  });

  return joinUnchanged(narrowed);
}
