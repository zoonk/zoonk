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

/**
 * Words of one kind in a row become one stretch, and inside a changed stretch the learner's words
 * come first, then what belongs there, as a correction reads.
 */
function toStretches(parts: AnswerDiffPart[]): AnswerDiffPart[] {
  const runs: AnswerDiffPart[][] = [];

  for (const part of parts) {
    const last = runs.at(-1);

    if (last && (last[0]?.kind === "same") === (part.kind === "same")) {
      last.push(part);
    } else {
      runs.push([part]);
    }
  }

  return runs.flatMap((run) =>
    (["same", "wrong", "right"] as const)
      .map((kind) => ({
        kind,
        text: run
          .filter((part) => part.kind === kind)
          .map((part) => part.text)
          .join(" "),
      }))
      .filter((part) => part.text),
  );
}

/** The unchanged stretches carry the spaces around them, so a struck word never strikes a space. */
function spaceOut(parts: AnswerDiffPart[]): AnswerDiffPart[] {
  return parts.map((part, index) => {
    if (part.kind !== "same") {
      return part;
    }

    const before = index > 0 ? " " : "";
    const after = index < parts.length - 1 ? " " : "";
    return { ...part, text: `${before}${part.text}${after}` };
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

/**
 * A checker's corrections placed in the learner's own sentence, each wrong part followed by its
 * fix. Null when a part can't be found there in order.
 */
export function placeCorrections({
  answer,
  corrections,
  from = 0,
}: {
  answer: string;
  corrections: readonly { right: string; wrong: string }[];
  from?: number;
}): AnswerDiffPart[] | null {
  const [correction, ...later] = corrections;

  if (!correction) {
    return [{ kind: "same" as const, text: answer.slice(from) }].filter((part) => part.text);
  }

  const start = correction.wrong ? answer.indexOf(correction.wrong, from) : -1;

  const rest =
    start === -1
      ? null
      : placeCorrections({ answer, corrections: later, from: start + correction.wrong.length });

  if (!rest) {
    return null;
  }

  return [
    ...[{ kind: "same" as const, text: answer.slice(from, start) }].filter((part) => part.text),
    { kind: "wrong", text: correction.wrong },
    { kind: "right", text: correction.right },
    ...rest,
  ];
}
