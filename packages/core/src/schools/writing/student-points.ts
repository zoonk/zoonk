import { z } from "zod";
import { type RubricRow } from "../work/assignment-content";
import { getWritingBand } from "./rubrics";
import { type DecidedPoint, levelSchema, spanSchema } from "./writing-points";

export const studentPointSchema = z.object({
  criterion: z.string(),
  id: z.string(),
  /** Never for a child, who gets words alone. */
  level: levelSchema.nullable(),
  reason: z.string(),
  span: spanSchema.nullable(),
});

export type StudentPoint = z.infer<typeof studentPointSchema>;

const NO_LEVEL = 0;

/**
 * What a student sees of what their teacher sent, what works first. A child gets two things and no levels:
 * what works best, and the one to work on. When the teacher only wrote, nothing says which those are, so
 * they get all of it.
 */
export function toStudentPoints({
  age,
  points,
  rubric,
}: {
  age: number | null;
  points: readonly DecidedPoint[];
  rubric: readonly RubricRow[];
}): StudentPoint[] {
  const said = points
    .flatMap((point) => {
      const row = rubric.find(({ id }) => id === point.id);
      return row && (point.reason || point.level) ? [{ ...point, criterion: row.criterion }] : [];
    })
    .toSorted((a, b) => (b.level ?? NO_LEVEL) - (a.level ?? NO_LEVEL));

  if (age !== null && getWritingBand(age) !== "children") {
    return said;
  }

  const [best, ...others] = said.filter(({ reason }) => reason !== "");

  if (said.every(({ level }) => level === null)) {
    return said;
  }

  return [best, others.at(-1)].flatMap((point) => (point ? [{ ...point, level: null }] : []));
}
