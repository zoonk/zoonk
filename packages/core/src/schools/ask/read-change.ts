import { type AnswerPart, type Change } from "./query-answer";
import { type SchoolQuery } from "./school-query";

/**
 * Less than a point either way is the same number to whoever runs a school: one child with a cold moves a class
 * of thirty by more than that in a week.
 */
const SAME = 0.01;
const PRECISION = 1e6;

/** A share is kept in floating point, where 0.93 - 0.92 is a little more than 0.01. */
export const roundShare = (share: number) => Math.round(share * PRECISION) / PRECISION;

/** Whether somebody asked if a number went up or down, whichever way they feared. */
export const asksOfChange = ({ point }: Pick<SchoolQuery, "point">) =>
  point === "fell" || point === "rose";

export function getMove({ before, value }: { before: number; value: number }) {
  const change = roundShare(value - before);

  if (Math.abs(change) < SAME) {
    return "stayed";
  }

  return change > 0 ? "rose" : "fell";
}

function compare({ before, value }: { before: number; value: number }): Change {
  const move = getMove({ before, value });

  return move === "stayed"
    ? { high: Math.max(before, value), is: move, low: Math.min(before, value) }
    : { before, is: move, value };
}

/** From the first to the last. One that went away and came back says so, since "stayed" would hide it. */
function readSeries(values: readonly number[]): Change {
  const [first] = values;
  const last = values.at(-1);

  if (first === undefined || last === undefined || values.length < 2) {
    return { is: "tooFew" };
  }

  const ends = compare({ before: first, value: last });

  if (ends.is !== "stayed") {
    return ends;
  }

  const [low, high] = [Math.min(...values), Math.max(...values)];

  if (getMove({ before: low, value: high }) === "stayed") {
    return { high, is: "stayed", low };
  }

  return { away: last - low > high - last ? low : high, is: "cameBack", value: last };
}

/**
 * How what somebody asked about changed. Null when they asked something else, or when one part is pointed at and
 * says it better: "Grade 6 fell the most".
 */
export function readChange({
  isSeries,
  parts,
  point,
  pointKey,
}: {
  /** The parts are days or months, first to last, and not places next to each other. */
  isSeries: boolean;
  parts: readonly AnswerPart[];
  point: SchoolQuery["point"];
  pointKey: string | null;
}): Change | null {
  if ((point !== "fell" && point !== "rose") || pointKey) {
    return null;
  }

  if (isSeries) {
    return readSeries(parts.flatMap(({ value }) => value ?? []));
  }

  const compared = parts.flatMap(({ before, value }) =>
    before === null || value === null ? [] : [{ before, value }],
  );

  const [first] = compared;

  if (!first) {
    return { is: "tooFew" };
  }

  return parts.length === 1
    ? compare(first)
    : {
        count: compared.filter((one) => getMove(one) === point).length,
        is: "some",
        of: compared.length,
        way: point,
      };
}
