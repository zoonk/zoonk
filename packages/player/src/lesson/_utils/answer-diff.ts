export type AnswerDiffPart = { kind: "right" | "same" | "wrong"; text: string };

type Token = { key: string; text: string };

const EDGE_PUNCTUATION = /^[\p{P}\p{S}]+|[\p{P}\p{S}]+$/gu;

/** Past this share of the right sentence changed, the two are different sentences, not one with a slip. */
const MOST_OF_IT = 0.6;

function toTokens(text: string): Token[] {
  return text
    .trim()
    .split(/\s+/u)
    .filter(Boolean)
    .map((word) => ({ key: word.replaceAll(EDGE_PUNCTUATION, "").toLowerCase(), text: word }));
}

type Lengths = readonly (readonly number[])[];

function lengthAt(lengths: Lengths, row: number, column: number): number {
  return lengths[row]?.[column] ?? 0;
}

/** The longest run of words the two share, counted from each pair of places to the sentences' ends. */
function commonLengths(answer: Token[], correct: Token[]): Lengths {
  const rows: number[][] = [correct.map(() => 0)];

  for (const said of answer.toReversed()) {
    const below = rows[0] ?? [];
    const row: number[] = [];

    for (const [column, right] of [...correct.entries()].toReversed()) {
      const after = row[0] ?? 0;
      const matched = said.key === right.key;
      row.unshift(matched ? (below[column + 1] ?? 0) + 1 : Math.max(below[column] ?? 0, after));
    }

    rows.unshift(row);
  }

  return rows;
}

function walk({
  answer,
  correct,
  lengths,
}: {
  answer: Token[];
  correct: Token[];
  lengths: Lengths;
}): AnswerDiffPart[] {
  const parts: AnswerDiffPart[] = [];
  const place = { column: 0, row: 0 };

  while (place.row < answer.length || place.column < correct.length) {
    const said = answer[place.row];
    const right = correct[place.column];

    const skipsSaid =
      lengthAt(lengths, place.row + 1, place.column) >=
      lengthAt(lengths, place.row, place.column + 1);

    if (said && right && said.key === right.key) {
      parts.push({ kind: "same", text: right.text });
      place.row += 1;
      place.column += 1;
    } else if (said && (!right || skipsSaid)) {
      parts.push({ kind: "wrong", text: said.text });
      place.row += 1;
    } else if (right) {
      parts.push({ kind: "right", text: right.text });
      place.column += 1;
    }
  }

  return parts;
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

type Stretch =
  | { kind: "same"; text: string }
  | { kind: "changed"; lead: string; right: string; trail: string; wrong: string };

/**
 * Words of one kind in a row become one stretch, and inside a changed stretch the learner's words
 * come first, then what belongs there, as a correction reads. The punctuation at a changed
 * stretch's ends is the right sentence's and stays out of what is struck and what is fixed.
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

    const right = splitEdges(joinWords(run, "right"));

    return {
      kind: "changed",
      lead: right.lead,
      right: right.core,
      trail: right.trail,
      wrong: splitEdges(joinWords(run, "wrong")).core,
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
  const said = toTokens(answer);
  const right = toTokens(correct);

  if (said.length === 0 || right.length === 0) {
    return null;
  }

  const parts = walk({ answer: said, correct: right, lengths: commonLengths(said, right) });
  const kept = parts.filter((part) => part.kind === "same").length;
  const changed = parts.some((part) => part.kind !== "same");

  if (!changed || kept < right.length * (1 - MOST_OF_IT)) {
    return null;
  }

  return spaceOut(toStretches(parts));
}

/** One side of a correction's punctuation is the sentence's own unless the fix changes it. */
function isKept(wrong: string, right: string): boolean {
  return right === wrong || right === "";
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

  const start = correction.wrong ? answer.indexOf(correction.wrong, from) : -1;

  const rest =
    start === -1
      ? null
      : placeEach({ answer, corrections: later, from: start + correction.wrong.length });

  if (!rest) {
    return null;
  }

  const wrong = splitEdges(correction.wrong);
  const right = splitEdges(correction.right);
  const lead = isKept(wrong.lead, right.lead) ? wrong.lead : "";
  const trail = isKept(wrong.trail, right.trail) ? wrong.trail : "";

  return [
    { kind: "same", text: `${answer.slice(from, start)}${lead}` },
    {
      kind: "wrong",
      text: correction.wrong.slice(lead.length, correction.wrong.length - trail.length),
    },
    { kind: "right", text: `${lead ? "" : right.lead}${right.core}${trail ? "" : right.trail}` },
    { kind: "same", text: trail },
    ...rest,
  ];
}

/**
 * A checker's corrections placed in the learner's own sentence, each wrong part followed by its
 * fix. The punctuation at a wrong part's ends stays the sentence's own, outside what is struck,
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

  if (!placed) {
    return null;
  }

  const parts: AnswerDiffPart[] = [];

  for (const part of placed.filter((each) => each.text)) {
    const last = parts.at(-1);

    if (last?.kind === "same" && part.kind === "same") {
      parts[parts.length - 1] = { kind: "same", text: `${last.text}${part.text}` };
    } else {
      parts.push(part);
    }
  }

  return parts;
}
