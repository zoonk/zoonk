import { alignAnswerWords } from "@zoonk/core/player/contracts/align-answer-words";
import { type AnswerDiffPart } from "@zoonk/learn/_components/answer-diff-parts";
import { isUnspaced, joinUnchanged, narrowUnspaced } from "@zoonk/learn/_utils/narrow-unspaced";

const EDGE_PUNCTUATION = /^[\p{P}\p{S}]+|[\p{P}\p{S}]+$/gu;

/** Past this share of the right sentence changed, the two are different sentences, not one with a slip. */
const MOST_OF_IT = 0.6;

function toWords(text: string): string[] {
  return text.trim().split(/\s+/u).filter(Boolean);
}

type Edges = { core: string; lead: string; trail: string };

/** A word apart from the punctuation at its ends. A token of punctuation alone stays whole. */
function splitEdges(text: string): Edges {
  const lead = /^[\p{P}\p{S}]+/u.exec(text)?.[0] ?? "";
  const trail = /[\p{P}\p{S}]+$/u.exec(text)?.[0] ?? "";

  return lead.length < text.length
    ? { core: text.slice(lead.length, text.length - trail.length), lead, trail }
    : { core: text, lead: "", trail: "" };
}

function joinWords(parts: AnswerDiffPart[], kind: AnswerDiffPart["kind"]): string {
  return parts
    .filter((part) => part.kind === kind)
    .map((part) => part.text)
    .join(" ");
}

/** The punctuation at a run's ends belongs to its first and last words, so a mark that stands alone stays in the run. */
function splitRun(text: string): { lead: string; right: string; trail: string } {
  const words = toWords(text);
  const { lead } = splitEdges(words.at(0) ?? "");
  const { trail } = splitEdges(words.at(-1) ?? "");
  return { lead, right: text.slice(lead.length, text.length - trail.length), trail };
}

type Stretch =
  | { kind: "same"; text: string }
  | { kind: "changed"; lead: string; right: string; trail: string; wrong: string };

/**
 * Words of one kind in a row become one stretch, and inside a changed stretch the learner's words
 * come first, then what belongs there, as a correction reads. The punctuation at a changed
 * stretch's ends is the right sentence's and stays out of what is struck and what is fixed, unless
 * it stands alone, as French writes " !".
 */
function toStretches(parts: AnswerDiffPart[]): Stretch[] {
  const runs: AnswerDiffPart[][] = [];

  for (const part of parts) {
    const last = runs.at(-1);

    if (last && (last[0]?.kind === "same") === (part.kind === "same")) {
      last.push(part);
    } else {
      runs.push([part]);
    }
  }

  return runs.map((run): Stretch => {
    if (run[0]?.kind === "same") {
      return { kind: "same", text: joinWords(run, "same") };
    }

    return {
      kind: "changed",
      ...splitRun(joinWords(run, "right")),
      wrong: splitRun(joinWords(run, "wrong")).right,
    };
  });
}

/**
 * The unchanged text carries the spaces and the punctuation around a change, so a struck word never
 * strikes a space or a period.
 */
function spaceOut(stretches: Stretch[]): AnswerDiffPart[] {
  return stretches.flatMap((stretch, index): AnswerDiffPart[] => {
    const before = stretches[index - 1];
    const after = stretches[index + 1];

    if (stretch.kind === "changed") {
      return [
        { kind: "same" as const, text: before ? "" : stretch.lead },
        { kind: "wrong" as const, text: stretch.wrong },
        { kind: "right" as const, text: stretch.right },
        { kind: "same" as const, text: after ? "" : stretch.trail },
      ].filter((part) => part.text);
    }

    const start = before?.kind === "changed" ? `${before.trail} ` : "";
    const end = after?.kind === "changed" ? ` ${after.lead}` : "";
    return [{ kind: "same", text: `${start}${stretch.text}${end}` }];
  });
}

function alignWords(said: string[], right: string[]) {
  return alignAnswerWords({
    expected: right,
    normalize: (word) => word.normalize("NFC").replaceAll(EDGE_PUNCTUATION, "").toLowerCase(),
    placed: said,
  });
}

/** Lessons ignore case and punctuation, so a fix only of those leaves the word as it reads. */
function diffWords({ answer, correct }: { answer: string; correct: string }): AnswerDiffPart[] {
  return narrowUnspaced(spaceOut(toStretches(alignWords(toWords(answer), toWords(correct)))));
}

/**
 * The right sentence with the learner's slips in it: what they wrote that isn't in it, then what
 * belongs there. Null when the two share too little to read as one sentence corrected, or nothing
 * differs but case and punctuation.
 */
export function diffAnswer({
  answer,
  correct,
}: {
  answer: string;
  correct: string;
}): AnswerDiffPart[] | null {
  const said = toWords(answer);
  const right = toWords(correct);

  if (said.length === 0 || right.length === 0) {
    return null;
  }

  const parts = alignWords(said, right);
  const kept = parts.filter((part) => part.kind === "same").length;
  const changed = parts.some((part) => part.kind !== "same");

  if (!changed || kept < right.length * (1 - MOST_OF_IT)) {
    return null;
  }

  return narrowUnspaced(spaceOut(toStretches(parts)));
}

/** One side of a correction's punctuation is the sentence's own unless the fix changes it. */
function isKept(wrong: string, right: string): boolean {
  return right === wrong || right === "";
}

const WORD_CHARACTER = /[\p{L}\p{M}\p{N}]/u;

/** Whether the text runs on across `index`, inside a word of a script that puts spaces between words. */
function isInsideWord(text: string, index: number): boolean {
  const before = text.slice(0, index).at(-1) ?? "";
  const after = text.slice(index)[0] ?? "";

  return [before, after].every((char) => WORD_CHARACTER.test(char) && !isUnspaced(char));
}

const CONTRACTION = /^['’]\p{L}/u;

/**
 * The first place `wrong` stands on its own, not as the start of a contraction ("you" in "you're"),
 * or the first at all when it's only ever part of a word.
 */
function findWrong({
  answer,
  from,
  wrong,
}: {
  answer: string;
  from: number;
  wrong: string;
}): number {
  const first = answer.indexOf(wrong, from);
  let start = first;

  while (start !== -1) {
    const end = start + wrong.length;

    if (
      !isInsideWord(answer, start) &&
      !isInsideWord(answer, end) &&
      !CONTRACTION.test(answer.slice(end))
    ) {
      return start;
    }

    start = answer.indexOf(wrong, start + 1);
  }

  return first;
}

function placeEach({
  answer,
  corrections,
  from,
}: {
  answer: string;
  corrections: readonly { right: string; wrong: string }[];
  from: number;
}): AnswerDiffPart[] | null {
  const [correction, ...later] = corrections;

  if (!correction) {
    return [{ kind: "same", text: answer.slice(from) }];
  }

  const start = correction.wrong ? findWrong({ answer, from, wrong: correction.wrong }) : -1;

  const rest =
    start === -1
      ? null
      : placeEach({ answer, corrections: later, from: start + correction.wrong.length });

  if (!rest) {
    return null;
  }

  const words = correction.wrong.trim();
  const before = correction.wrong.slice(0, correction.wrong.indexOf(words));
  const after = correction.wrong.slice(before.length + words.length);
  const wrong = splitEdges(words);
  const right = splitEdges(correction.right.trim());
  const lead = isKept(wrong.lead, right.lead) ? wrong.lead : "";
  const trail = isKept(wrong.trail, right.trail) ? wrong.trail : "";

  return [
    { kind: "same", text: `${answer.slice(from, start)}${before}${lead}` },
    ...diffWords({
      answer: words.slice(lead.length, words.length - trail.length),
      correct: `${lead ? "" : right.lead}${right.core}${trail ? "" : right.trail}`,
    }),
    { kind: "same", text: `${trail}${after}` },
    ...rest,
  ];
}

/**
 * A checker's corrections placed in the learner's own sentence, each wrong word followed by its
 * fix: a checker may correct a whole phrase, and only the words it changes beyond case and
 * punctuation are struck. The punctuation at a wrong part's ends stays the sentence's own, outside what is struck,
 * unless the fix changes it. Null when a part can't be found there in order.
 */
export function placeCorrections({
  answer,
  corrections,
}: {
  answer: string;
  corrections: readonly { right: string; wrong: string }[];
}): AnswerDiffPart[] | null {
  const placed = placeEach({ answer, corrections, from: 0 });

  return placed && joinUnchanged(placed);
}
